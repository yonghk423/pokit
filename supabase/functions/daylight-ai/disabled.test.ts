const runtime = globalThis as typeof globalThis & { Deno?: { serve: (handler: Handler) => void } };
type Handler = (request: Request) => Response;
const previousDeno = runtime.Deno;
let handle: Handler;

beforeAll(() => {
  runtime.Deno = { serve: handler => { handle = handler; } };
  require('./disabled');
});
afterAll(() => { runtime.Deno = previousDeno; });
afterEach(() => { jest.restoreAllMocks(); });

it.each(['yourday-ai', 'daylight-ai'])('retires %s without reading uploads or calling other services', async name => {
  const network = jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('unexpected network request'));
  const url = 'https://example.test/functions/v1/' + name;
  const health = handle(new Request(url + '/health'));
  expect(health.status).toBe(200);
  expect(await health.json()).toEqual({ ready: false, remaining: 0 });
  for (const path of ['/jobs', '/jobs/old/render/0', '/jobs/old/saved', '/jobs/old/cancel', '/cleanup']) {
    const request = new Request(url + path, { method: 'POST', body: 'unread' });
    expect(handle(request).status).toBe(410);
    expect(request.bodyUsed).toBe(false);
  }
  expect(handle(new Request(url + '/jobs/old')).status).toBe(410);
  expect(network).not.toHaveBeenCalled();
});
