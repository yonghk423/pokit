import { handle } from './handler.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const role = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const webhook = Deno.env.get('DAYLIGHT_CRASH_SLACK_WEBHOOK') ?? '';
const keys = Object.values(JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}'));

Deno.serve((req) =>
  handle(req, {
    accepts: (key) => key.startsWith('sb_publishable_') && keys.includes(key),
    async reserve({ kind, version, errorType }) {
      if (!/^https:\/\/hooks\.slack\.com\/services\/T[A-Z0-9]+\/B[A-Z0-9]+\/[A-Za-z0-9_-]+$/.test(webhook)) {
        throw Error('unconfigured');
      }
      const response = await fetch(url + '/rest/v1/rpc/reserve_daylight_crash_alert', {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(2500),
        headers: { apikey: role, Authorization: 'Bearer ' + role, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_kind: kind, p_version: version, p_error_type: errorType }),
      });
      if (!response.ok) throw Error('limiter unavailable');
      return await response.json() === true;
    },
    async send(text) {
      const response = await fetch(webhook, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(4000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, unfurl_links: false, unfurl_media: false }),
      });
      return response.ok && (await response.text()).trim() === 'ok';
    },
  })
);
