// Use an individual PGSERVICE login that may SET ROLE village_moderator.
// --local is pinned to the isolated phase-three test container.
import { spawnSync } from "node:child_process";
const args = process.argv.slice(2);
const local = args[0] === "--local";
if (local) args.shift();
const [op = "queue", target] = args;
const noArg = ["queue", "history", "purge", "restrictions"];
const byId = [
  "hide",
  "restore",
  "resolve",
  "restrict_name",
  "release_name",
  "suspend",
  "resume",
  "hide_post",
  "restore_post",
  "resume_id",
  "release_name_id",
];
if (
  args.length > 2 ||
  !(
    (noArg.includes(op) && !target) ||
    (byId.includes(op) && /^[1-9]\d{0,17}$/.test(target)) ||
    (op === "mode" && ["on", "read_only", "off"].includes(target))
  )
) {
  console.error(
    "Expected queue | history | restrictions | purge | mode on/read_only/off | " +
      byId.join("/") +
      " ID",
  );
  process.exit(2);
}
if (!local && !process.env.PGSERVICE)
  throw Error("Configure a moderator PGSERVICE first");
const db = local
  ? [
      "docker",
      "exec",
      "-i",
      "supabase_db_daylight-village-phase3",
      "psql",
      "-U",
      "supabase_admin",
      "-d",
      "postgres",
    ]
  : ["psql"];
const sql =
  (local ? "set session authorization village_qa_operator;" : "") +
  "begin; set local role village_moderator; select village_ops.manage('" +
  op +
  "'," +
  (byId.includes(op) ? target : "null") +
  "," +
  (op === "mode" ? "'" + target + "'" : "null") +
  "); commit;";
const r = spawnSync(
  db[0],
  [...db.slice(1), "-X", "-qAt", "-v", "ON_ERROR_STOP=1"],
  { encoding: "utf8", input: sql },
);
if (r.status !== 0) throw Error(r.stderr || "Moderator connection failed");
console.log(JSON.stringify(JSON.parse(r.stdout), null, 2));
