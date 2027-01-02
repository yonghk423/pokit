import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { Buffer } from "node:buffer";

type Config = {
  url: string;
  databaseKey: string;
  chatKey: string;
  workspaceKeys?: string[];
  cloudChatHash?: string;
  botToken: string;
  signingSecret: string;
  team: string;
  channel: string;
};

function matches(value: string | null, expected: string) {
  if (!value || !expected) return false;
  const a = Buffer.from(value);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function verifySlack(req: Request, raw: string, key: string) {
  const stamp = req.headers.get("x-slack-request-timestamp");
  if (
    !key || !stamp || !/^\d+$/.test(stamp) ||
    Math.abs(Date.now() / 1000 - Number(stamp)) > 300
  ) {
    return false;
  }
  const hmac = createHmac("sha256", key)
    .update("v0:" + stamp + ":" + raw)
    .digest("hex");
  return matches(req.headers.get("x-slack-signature"), "v0=" + hmac);
}

const empty = (status = 200) => new Response(null, { status });
const timestamp = /^\d{10,}\.\d{6}$/;

export function createHandler(config: Config, request = fetch) {
  async function db(
    path: string,
    data?: unknown,
    method = data ? "POST" : "GET",
  ) {
    const res = await request(config.url + "/rest/v1/" + path, {
      method,
      headers: {
        apikey: config.databaseKey,
        ...(!config.databaseKey.startsWith("sb_secret_") && {
          Authorization: "Bearer " + config.databaseKey,
        }),
        "content-type": "application/json",
        ...(method === "PATCH" && { Prefer: "return=representation" }),
      },
      body: data ? JSON.stringify(data) : undefined,
      signal: AbortSignal.timeout(4500),
      redirect: "error",
    });
    if (!res.ok) throw new Error("Chat storage unavailable");
    return res;
  }

  async function receive(req: Request, raw: string) {
    if (!verifySlack(req, raw, config.signingSecret)) return empty(401);
    const envelope = JSON.parse(raw);
    if (envelope.type === "url_verification") {
      return Response.json({ challenge: envelope.challenge });
    }
    const event = envelope.event;
    if (
      envelope.type !== "event_callback" ||
      envelope.team_id !== config.team ||
      !config.team ||
      event?.type !== "message" ||
      event.channel !== config.channel ||
      !config.channel ||
      !event.user ||
      event.bot_id ||
      event.bot_profile ||
      event.subtype ||
      !timestamp.test(event.thread_ts) ||
      !timestamp.test(event.ts) ||
      event.ts === event.thread_ts ||
      typeof event.text !== "string" ||
      !event.text.trim()
    ) {
      return empty();
    }
    const body = event.text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(
      /&amp;/g,
      "&",
    );
    await db("rpc/daylight_chat_reply", {
      p_thread: event.thread_ts,
      p_ts: event.ts,
      p_body: body,
    });
    return empty();
  }

  async function chat(raw: string) {
    if (
      !config.botToken || !config.channel || !config.signingSecret ||
      !config.team
    ) return empty(503);
    const { owner, network, message, latest } = JSON.parse(raw);
    if (typeof owner !== "string" || !/^[a-f0-9]{64}$/.test(owner)) {
      return empty(400);
    }
    if (!message) {
      const history = await db("rpc/daylight_chat_history_if_changed", {
        p_owner: owner,
        p_latest: latest ?? null,
      });
      return Response.json(await history.json());
    }
    const { body, id, profile } = message;
    const reserved = await (
      await db("rpc/daylight_chat_reserve", {
        p_owner: owner,
        p_client: id,
        p_network: network,
        p_body: body,
        p_first: !!profile,
      })
    ).json();
    if (reserved.status === "delivered") return Response.json({ sent: true });
    if (reserved.status !== "send") {
      return empty(reserved.status === "limited" ? 429 : 409);
    }

    const title = profile
      ? [
        "새 문의 #" + reserved.id.slice(0, 8),
        profile.source,
        profile.locale,
        profile.country,
        profile.gender,
        profile.age,
      ]
        .filter(Boolean)
        .join(" · ")
      : "방문자";
    const slack = await request("https://slack.com/api/chat.postMessage", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(7000),
      headers: {
        authorization: "Bearer " + config.botToken,
        "content-type": "application/json; charset=utf-8",
      },
      body: JSON.stringify({
        channel: config.channel,
        thread_ts: reserved.thread || undefined,
        text: title,
        mrkdwn: false,
        unfurl_links: false,
        unfurl_media: false,
        blocks: [
          { type: "section", text: { type: "plain_text", text: title } },
          { type: "section", text: { type: "plain_text", text: body } },
          ...(!reserved.thread
            ? [
              {
                type: "context",
                elements: [
                  {
                    type: "plain_text",
                    text: "이 스레드의 텍스트 답글은 방문자에게 표시됩니다.",
                  },
                ],
              },
            ]
            : []),
        ],
      }),
    });
    const result = await slack.json();
    const resource = "daylight_chat_messages?id=eq." + reserved.id +
      "&slack_ts=is.null";
    if (
      !slack.ok || !result.ok || !timestamp.test(result.ts) ||
      result.channel !== config.channel
    ) {
      await db(resource, undefined, "DELETE");
      return empty(slack.status === 429 ? 429 : 502);
    }
    const saved = await db(
      resource + "&select=id",
      { slack_ts: result.ts, thread_ts: reserved.thread || result.ts },
      "PATCH",
    );
    if (!(await saved.json()).length) throw new Error("Expired reservation");
    return Response.json({ sent: true });
  }

  return async (req: Request) => {
    const path = new URL(req.url).pathname.split("/").pop();
    if (req.method !== "POST" || (path !== "events" && path !== "chat")) {
      return empty(404);
    }
    if (
      path === "chat" &&
      !(config.cloudChatHash && matches(
        createHash("sha256").update(req.headers.get("x-daylight-chat") || "").digest("hex"),
        config.cloudChatHash,
      )) &&
      ![config.chatKey, ...(config.workspaceKeys ?? [])].some((key) =>
        matches(req.headers.get("x-daylight-chat"), key)
      )
    ) {
      return empty(401);
    }
    if (path === "events" && !req.headers.has("x-slack-signature")) {
      return empty(401);
    }
    if (Number(req.headers.get("content-length")) > 262144) return empty(413);
    try {
      const raw = await req.text();
      if (raw.length > 262144) return empty(413);
      return await (path === "events" ? receive(req, raw) : chat(raw));
    } catch {
      return empty(503);
    }
  };
}
