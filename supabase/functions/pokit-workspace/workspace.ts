import { createHash, timingSafeEqual } from "node:crypto";
import { Buffer } from "node:buffer";

type Config = { url: string; databaseKey: string; tokenHash: string; cloudHash?: string };
const event = "pokit_workspace_events";
const uuid = "[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}";
const statusPath = new RegExp(
  "^pokit_workspace_events[?]kind=eq[.]feedback&id=eq[.]" + uuid +
    "&select=id$",
);
const sentPath = new RegExp("^pokit_workspace_events[?]id=eq[.]" + uuid + "$");
const fail = (status: number) => new Response(null, { status });

function matches(value: string | null, expected: string) {
  if (!value || value.length < 32 || !/^[a-f0-9]{64}$/.test(expected)) {
    return false;
  }
  return timingSafeEqual(
    createHash("sha256").update(value).digest(),
    Buffer.from(expected, "hex"),
  );
}

// Reconstruct only the operations used by pokit-web/src/lib/ai/store.ts.
// Never pass through client-supplied relation names, joins, filters or headers.
function operation(
  method: string,
  path: string,
  body: Record<string, unknown>,
) {
  if (method === "GET" && path === event + "?order=created_at.desc&limit=500") {
    return {};
  }
  const fields = Object.keys(body);
  if (method === "POST") {
    if (path === "rpc/pokit_claim_notification_v3" && !fields.length) return {};
    if (
      path === "rpc/pokit_reserve_generation" && fields.length === 1 &&
      typeof body.daily_limit === "number" &&
      Number.isInteger(body.daily_limit) &&
      body.daily_limit > 0 && body.daily_limit <= 1000
    ) return {};
    if (path === event || path === event + "?on_conflict=id") {
      if (
        !fields.length || !fields.every((k) =>
          [
            "id",
            "kind",
            "mode",
            "created_at",
            "duration_ms",
            "rating",
            "role",
            "comment",
            "slack_due_at",
            "review_target",
            "review_status",
            "share_suggestion",
            "suggestion_document",
          ].includes(k)
        )
      ) return null;
      return path === event ? {} : { prefer: "resolution=ignore-duplicates" };
    }
  }
  if (method === "PATCH" && fields.length === 1) {
    if (sentPath.test(path) && body.slack_due_at === null) return {};
    if (
      statusPath.test(path) && typeof body.review_status === "string" &&
      ["received", "reviewing", "resolved"].includes(body.review_status)
    ) {
      return { prefer: "return=representation" };
    }
  }
  return null;
}

export function createWorkspace(
  config: Config,
  chat: (req: Request) => Promise<Response>,
  request = fetch,
) {
  return async (req: Request) => {
    const url = new URL(req.url);
    const path = url.pathname.replace(/^\/pokit-workspace(?=\/)/, "");
    // Next.js appends the original function path to WORKSPACE_SUPABASE_URL.
    if (
      path === "/events" || path === "/chat" ||
      path === "/functions/v1/daylight-chat/chat"
    ) {
      return chat(req);
    }
    if (!path.startsWith("/rest/v1/")) return fail(404);
    const supplied = req.headers.get("apikey");
    if (!matches(supplied, config.tokenHash) && !matches(supplied, config.cloudHash || "")) return fail(401);
    const resource = path.slice("/rest/v1/".length) + url.search;
    if (Number(req.headers.get("content-length")) > 65536) return fail(413);
    let data: Record<string, unknown> = {};
    if (req.method !== "GET") {
      try {
        const raw = await req.text();
        if (raw.length > 65536) return fail(413);
        data = JSON.parse(raw);
        if (!data || typeof data !== "object" || Array.isArray(data)) {
          return fail(400);
        }
      } catch {
        return fail(400);
      }
    }
    const op = operation(req.method, resource, data);
    if (!op) return fail(404);
    try {
      const headers = new Headers({
        apikey: config.databaseKey,
        "Content-Type": "application/json",
      });
      if (!config.databaseKey.startsWith("sb_secret_")) {
        headers.set("Authorization", "Bearer " + config.databaseKey);
      }
      if (op.prefer) headers.set("Prefer", op.prefer);
      const res = await request(config.url + "/rest/v1/" + resource, {
        method: req.method,
        headers,
        body: req.method === "GET" ? undefined : JSON.stringify(data),
        redirect: "error",
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) return fail(502);
      return new Response(res.body, {
        status: res.status,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "private, no-store",
        },
      });
    } catch {
      return fail(503);
    }
  };
}
