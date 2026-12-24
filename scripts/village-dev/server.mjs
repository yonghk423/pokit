// Loopback only. Never connects to Supabase. Browser origins cannot mint tickets.
import { PGlite } from "@electric-sql/pglite";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const db = new PGlite(process.env.VILLAGE_TEST_DB || "memory://");
const sql = (name) =>
  readFileSync(
    new URL("../../supabase/migrations/" + name + ".sql", import.meta.url),
    "utf8",
  );
if (
  !(await db.query("select to_regclass('village_private.posts') as existing"))
    .rows[0].existing
) {
  await db.exec(`begin;create role anon;create role authenticated;create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$select current_setting('test.actor')::uuid$$;
${sql("20261222190000_village_bridge")}
${sql("20261222200000_village_posts")}
commit;`);
}
if (
  !(await db.query("select to_regclass('village_private.backend') as existing"))
    .rows[0].existing
) {
  await db.exec(`begin;
    ${sql("20261222210000_village_read_write")}
    insert into village_private.backend(digest) values(sha256(convert_to('development','UTF8')));
  commit;`);
}
if (
  !(await db.query("select to_regclass('village_private.policy') as existing"))
    .rows[0].existing
) {
  await db.exec(`begin;
 alter table auth.users add column if not exists is_anonymous boolean not null default true;
 ${sql("20261222230000_village_safety")}
 commit;`);
}
if (!(await db.query("select to_regclass('village_private.test_readers') as existing")).rows[0].existing) {
  await db.exec(`begin;
    ${sql("20261223001000_village_rollout")}
    update village_private.backend set released=true;
  commit;`);
}
if (!(await db.query("select position('data->''create''' in pg_get_functiondef('public.village_feed(text,jsonb,uuid,text,text)'::regprocedure)) as installed")).rows[0].installed) {
  await db.exec(sql("20261223090000_village_profile"));
}
if (!(await db.query("select to_regclass('village_private.village_profiles_nickname_key') as existing")).rows[0].existing) {
  await db.exec(sql("20261223140000_village_unique_nickname"));
}
if (!(await db.query("select to_regclass('village_private.bookmarks') as existing")).rows[0].existing) {
  await db.exec(sql("20261223143000_village_bookmarks"));
}
if (!(await db.query("select position('unhide' in pg_get_functiondef('public.village_feed(text,jsonb,uuid,text,text)'::regprocedure)) as existing")).rows[0].existing) {
  await db.exec(sql("20261224150000_village_hidden"));
}
const server = createServer(async (req, res) => {
  res.setHeader("Content-Type", "application/json");
  try {
    if (
      req.method !== "POST" ||
      req.headers.origin ||
      req.headers.host !== "127.0.0.1:3117" ||
      req.headers["content-type"] !== "application/json"
    )
      throw Error();
    let raw = "";
    req.setEncoding("utf8");
    for await (const s of req) {
      raw += s;
      if (raw.length > 20000) throw Error();
    }
    const p = JSON.parse(raw);
    const value = await db.transaction(async (tx) => {
      if (["/ticket", "/edit", "/delete-account"].includes(req.url)) {
        if (!/^[a-f0-9-]{36}$/.test(p.identity)) throw Error();
        const uid = createHash("sha256")
          .update(p.identity)
          .digest("hex")
          .slice(0, 32);
        if (req.url === "/ticket")
          await tx.query(
            "insert into auth.users(id) values ($1) on conflict do nothing",
            [uid],
          );
        await tx.query("select set_config('test.actor',$1,true)", [uid]);
        await tx.exec("set local role authenticated");
        if (req.url === "/delete-account") {
          return (
            await tx.query(
              "select public.delete_my_daylight_account($1) as result",
              [p.confirm],
            )
          ).rows[0].result;
        }
        if (req.url === "/edit") {
          return (
            await tx.query("select public.village_edit_edition($1) as result", [
              p.postId,
            ])
          ).rows[0].result;
        }
        return (
          await tx.query("select public.issue_village_ticket($1) as result", [
            p.doc,
          ])
        ).rows[0].result;
      }
      await tx.exec("set local role anon");
      await tx.query("select set_config('request.headers',$1,true)", [
        JSON.stringify({
          "x-village-service": req.headers["x-village-service"],
          "x-village-network": req.headers["x-village-network"],
        }),
      ]);
      if (req.url === "/rest/v1/rpc/exchange_village_ticket")
        return (
          await tx.query(
            "select public.exchange_village_ticket($1,$2,$3,$4) as result",
            [p.ticket, p.doc, p.session_hash, p.csrf_hash],
          )
        ).rows[0].result;
      if (req.url === "/rest/v1/rpc/village_feed")
        return (
          await tx.query(
            "select public.village_feed($1,$2,$3,$4,$5) as result",
            [p.action, JSON.stringify(p.data), p.doc, p.token, p.csrf],
          )
        ).rows[0].result;
      throw Error();
    });
    res.end(JSON.stringify(value));
  } catch {
    res.writeHead(400);
    res.end("null");
  }
});
server.listen(3117, "127.0.0.1", () =>
  console.log("Village local PostgreSQL ready"),
);
