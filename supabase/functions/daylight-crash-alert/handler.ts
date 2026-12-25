const titles = new Map([
  ['fatal_js', 'JS Fatal 예외'],
  ['non_fatal_js', 'JS Non-fatal 예외'],
  ['previous_execution', '이전 실행에서 네이티브 크래시 감지'],
  ['recorded', '기록된 에러'],
]);
const types = new Set([
  'Error',
  'TypeError',
  'RangeError',
  'ReferenceError',
  'SyntaxError',
  'URIError',
  'EvalError',
  'AggregateError',
  'AbortError',
  'NetworkError',
  'Other',
]);

export type Report = { kind: string; version: string; errorType: string };
type Services = {
  accepts: (key: string) => boolean;
  reserve: (report: Report) => Promise<boolean>;
  send: (text: string) => Promise<boolean>;
};

const reply = (status: number) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });
const limit = 512;

async function readReport(req: Request): Promise<Report | null> {
  const reader = req.body?.getReader();
  if (!reader) return null;
  const data = new Uint8Array(limit);
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.length > limit) {
        await reader.cancel();
        return null;
      }
      data.set(value, size);
      size += value.length;
    }
    const body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data.subarray(0, size)));
    if (body === null || typeof body !== 'object' || Object.keys(body).length !== 3) return null;
    const { kind, version, errorType } = body;
    if (
      !titles.has(kind) || !types.has(errorType) || typeof version !== 'string' ||
      !/^(?:unknown|\d{1,4}\.\d{1,4}\.\d{1,4})$/.test(version)
    ) return null;
    return { kind, version, errorType };
  } catch {
    return null;
  }
}

// The app key is public. Never trust the caller to choose text or a destination.
export async function handle(req: Request, service: Services): Promise<Response> {
  if (req.method !== 'POST') return reply(405);
  const key = req.headers.get('apikey');
  if (!key || !service.accepts(key)) return reply(401);
  if (req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return reply(415);
  }
  if (Number(req.headers.get('content-length')) > limit) return reply(413);
  const report = await readReport(req);
  if (!report) return reply(400);
  try {
    if (!await service.reserve(report)) return reply(429);
    const text = [
      '*[Daylight Crash]* ' + titles.get(report.kind),
      '• ' + report.errorType + ' · iOS ' + report.version,
      '• ' + new Date().toISOString(),
    ].join('\n');
    return reply(await service.send(text) ? 204 : 502);
  } catch {
    // Network errors can include credentials in their URLs. Never log them.
    return reply(503);
  }
}
