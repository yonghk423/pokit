import { handle } from './handler.ts';

const report = { kind: 'fatal_js', version: '2.6.5', errorType: 'TypeError' };
const headers = { 'Content-Type': 'application/json', apikey: 'public' };
function request(body: unknown = report, overrides: RequestInit = {}) {
  return new Request('https://example.com/', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    ...overrides,
  });
}
function assert(value: unknown): asserts value {
  if (!value) throw Error('assertion failed');
}
const services = {
  accepts: (key: string) => key === 'public',
  reserve: async () => true,
  send: async () => true,
};

Deno.test('recognizes the four report kinds without accepting arbitrary text', async () => {
  for (const kind of ['non_fatal_js', 'fatal_js', 'recorded', 'previous_execution']) {
    let count = 0;
    const response = await handle(request({ ...report, kind }), {
      ...services,
      send: async (text) => {
        count++;
        assert(text.includes('TypeError') && text.includes('2.6.5'));
        return true;
      },
    });
    assert(response.status === 204 && count === 1);
  }
});

Deno.test('rejects bad credentials, oversized input, raw messages and Slack markup before database or delivery', async () => {
  let used = false;
  for (
    const req of [
      request(report, { headers: { apikey: 'bad' } }),
      request(report, { headers: { apikey: 'public' } }),
      request(report, { body: ' '.repeat(512) + JSON.stringify(report) }),
      request(report, { body: '{' }),
      request({ ...report, errorType: '<!channel>' }),
      request({ ...report, version: '2.6.5\nhello' }),
      request({ ...report, kind: 'constructor' }),
      request({ ...report, title: 'sensitive' }),
      request({ ...report, detail: 'user@example.com' }),
      request({ ...report, webhook: 'https://example.org/' }),
      new Request('https://example.com/'),
    ]
  ) {
    const response = await handle(req, {
      ...services,
      reserve: async () => {
        used = true;
        return true;
      },
    });
    assert(response.status >= 400 && response.status < 500 && !used);
  }
});

Deno.test('limited and unavailable requests never send and never return provider errors', async () => {
  let sent = false;
  const send = async () => {
    sent = true;
    return true;
  };
  const fail = async (): Promise<boolean> => {
    throw Error('private-url');
  };
  assert((await handle(request(), { ...services, reserve: async () => false, send })).status === 429);
  assert((await handle(request(), { ...services, reserve: fail, send })).status === 503 && !sent);
  const result = await handle(request(), { ...services, send: fail });
  assert(result.status === 503 && await result.text() === '');
  assert((await handle(request(), { ...services, send: async () => false })).status === 502);
});
