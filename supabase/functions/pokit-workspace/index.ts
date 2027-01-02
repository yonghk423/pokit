import { createHandler } from "./chat.ts";
import { createWorkspace } from "./workspace.ts";

const env = (key: string) => Deno.env.get(key) || "";
const db = {
  url: env("SUPABASE_URL"),
  databaseKey: env("SUPABASE_SERVICE_ROLE_KEY") ||
    JSON.parse(env("SUPABASE_SECRET_KEYS") || "{}").default,
};
const chat = createHandler({
  ...db,
  chatKey: env("DAYLIGHT_CHAT_KEY"),
  cloudChatHash: env("POKIT_RUN_CHAT_SHA256"),
  workspaceKeys: [env("DAYLIGHT_PRODUCTION_CHAT_KEY")],
  botToken: env("DAYLIGHT_SLACK_BOT_TOKEN"),
  signingSecret: env("DAYLIGHT_SLACK_SIGNING_SECRET"),
  channel: env("DAYLIGHT_SLACK_CHANNEL"),
  team: env("DAYLIGHT_SLACK_TEAM"),
});
Deno.serve(
  createWorkspace({ ...db, tokenHash: env("POKIT_WEB_TOKEN_SHA256"), cloudHash: env("POKIT_RUN_WEB_SHA256") }, chat),
);
