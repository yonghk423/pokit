type Identity = { provider: string; id?: string; identity_data?: { sub?: string } };
type Reader = { id: string; is_anonymous: boolean; identities?: Identity[] };
type Services = {
  user: (authorization: string) => Promise<Reader | null>;
  remove: (authorization: string) => Promise<boolean>;
  revoke: (token: string, subject: string) => Promise<boolean>;
};

const reply = (status: number, body: object = { error: 'unavailable' }) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

// No service-role key, administrator API or caller-chosen destination.
export async function handle(req: Request, service: Services) {
  if (req.method !== 'POST') return reply(405);
  const authorization = req.headers.get('authorization');
  if (!authorization || !/^Bearer [^\s]+$/.test(authorization)) return reply(401);
  if (req.headers.get('content-type')?.split(';')[0] !== 'application/json') return reply(415);
  if (Number(req.headers.get('content-length')) > 8192) return reply(413);
  let input;
  try {
    const raw = await req.text();
    if (raw.length > 8192) return reply(413);
    input = JSON.parse(raw);
  } catch { return reply(400); }
  if (input?.confirmDeletion !== true || typeof input?.owner !== 'string' || !input.owner) return reply(400);
  const token = input.appleRefresh;
  if (token != null && (typeof token !== 'string' || token.length > 4096)) return reply(400);
  let subject;
  try {
    const user = await service.user(authorization);
    if (!user || user.id !== input.owner || user.is_anonymous !== false) return reply(403);
    const identity = user.identities?.find(item => item.provider === 'apple');
    if (!identity) return reply(403);
    subject = identity.identity_data?.sub || identity.id;
    // The existing RPC checks auth.uid(), the session and explicit consent.
    if (!await service.remove(authorization)) return reply(403);
  } catch { return reply(503); }
  // An unavailable provider must not block deletion or cause a second delete.
  let revoked = false;
  if (token && subject) {
    try { revoked = await service.revoke(token, subject); } catch { /* Show manual instructions. */ }
  }
  return reply(200, { deleted: true, revoked });
}
