import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { createWorkspace } from "./workspace.ts";
import { createHandler } from "./chat.ts";

// Run these same handler checks in both the app CI and the edge runtime.
const runTest = typeof Deno === "undefined"
  ? (globalThis as unknown as { test: typeof Deno.test }).test
  : Deno.test;

const key = "w".repeat(50);
const db = { url: "https://db.invalid", databaseKey: "sb_secret_test" };
const config = {
  ...db,
  tokenHash: createHash("sha256").update(key).digest("hex"),
};
const chat = createHandler({
  ...db,
  chatKey: "",
  workspaceKeys: ["c".repeat(64)],
  botToken: "test",
  signingSecret: "test",
  channel: "test",
  team: "test",
}, () => Promise.resolve(Response.json({ messages: [] })));
const calls: Request[] = [];
const route = createWorkspace(config, chat, (url, init) => {
  calls.push(new Request(url, init));
  return Promise.resolve(Response.json([]));
});
const make = (path: string, method = "GET", body?: unknown, token = key) =>
  route(
    new Request("https://test.invalid/pokit-workspace/rest/v1/" + path, {
      method,
      headers: {
        apikey: token,
        "Accept-Profile": "auth",
        Prefer: "return=representation",
      },
      body: JSON.stringify(body),
    }),
  );
const id = "52885d18-b416-4393-b108-9805f65c2ad7";
const events = "pokit_workspace_events";
const list = events + "?order=created_at.desc&limit=500";

runTest("Only exact web operations pass, without forwarding caller headers", async () => {
  calls.length = 0;
  assert.equal((await make(list, "GET", undefined, "wrong")).status, 401);
  for (
    const path of [
      "users",
      "daylight_chat_messages",
      list + "&select=*",
      "rpc/daylight_chat_reply",
      events,
    ]
  ) {
    assert.equal((await make(path)).status, 404);
  }
  assert.equal(
    (await make("rpc/pokit_reserve_generation", "POST", { daily_limit: 1001 }))
      .status,
    404,
  );
  assert.equal(
    (await make(events + "?id=eq." + id, "PATCH", { comment: "x" })).status,
    404,
  );
  assert.equal(
    (await make(events, "POST", [{ kind: "feedback" }])).status,
    400,
  );
  assert.equal(calls.length, 0);
  for (
    const task of [
      make(list),
      make("rpc/pokit_reserve_generation", "POST", { daily_limit: 1 }),
      make("rpc/pokit_claim_notification_v3", "POST", {}),
      make(events, "POST", { kind: "generation", mode: "sample" }),
      make(events + "?on_conflict=id", "POST", { kind: "feedback", id }),
      make(events + "?kind=eq.feedback&id=eq." + id + "&select=id", "PATCH", {
        review_status: "resolved",
      }),
      make(events + "?id=eq." + id, "PATCH", { slack_due_at: null }),
    ]
  ) assert.equal((await task).status, 200);
  assert.equal(calls.length, 7);
  for (const call of calls) {
    assert.equal(call.headers.get("apikey"), db.databaseKey);
    assert.equal(call.headers.get("Accept-Profile"), null);
    assert.equal(
      call.headers.has("Prefer"),
      call.url.endsWith("select=id") || call.url.endsWith("?on_conflict=id"),
    );
  }
});
runTest("Slack and both chat routes have independent authentication", async () => {
  for (const path of ["chat", "events", "functions/v1/daylight-chat/chat"]) {
    const url = "https://test.invalid/pokit-workspace/" + path;
    const body = JSON.stringify({ owner: "1".repeat(64) });
    const req = (secret: string) =>
      route(
        new Request(url, {
          method: "POST",
          headers: { apikey: key, "x-daylight-chat": secret },
          body,
        }),
      );
    assert.equal((await req(key)).status, 401);
    assert.equal(
      (await req("c".repeat(64))).status,
      path === "events" ? 401 : 200,
    );
  }
});
