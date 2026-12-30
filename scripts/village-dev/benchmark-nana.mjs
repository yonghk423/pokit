// Run from pokit-web with node --import tsx. No network unless --live is explicit.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import * as util from 'node:util';

const require = createRequire(import.meta.url);
const { isGreeting, payload, consume, tokenCost } =
  require('../../../pokit-web/src/app/api/library-notes/v1/ai/model.ts');
const models = ['gpt-5.4-mini', 'gpt-5.4-nano'];
const samples = [
  ['ko', '안녕하세요'], ['ko', '반가워요!'],
  ['en', 'Hello!'], ['en', 'Good morning'],
  ['ja', 'こんにちは'], ['ja', 'こんばんは！'],
  ['zh-TW', '你好'], ['zh-TW', '早安！'],
];

const entry = { source: 'yes24', book: { itemId: 42, title: '예시 도서', author: '작가' } };
let checks = 0;
for (const withBooks of [true, false]) {
  for (let count = 0; count <= 10; count++) {
    const history = Array.from({ length: count }, (_, i) => ({
      question: '질문 ' + i, answer: '답변 ' + i, at: '2026-12-29T00:00:00Z',
      entry: withBooks ? entry : undefined,
    }));
    const context = history.slice(-4).map(({question, answer}) => ({question, answer}));
    for (const locale of ['ko', 'en', 'ja', 'zh-TW']) {
      for (const books of [[], [entry]]) {
        const build = turns => payload(models[0], locale, 'test', turns, 'fiction', books);
        assert.deepEqual(build(context), build(history));
        checks++;
      }
    }
  }
}
console.error('Identical Mini payloads:', checks);

// Replay the measured completions across arbitrarily split SSE chunks, offline.
async function replay() {
  const file = new URL('../../docs/development/daylight-ai-samples.jsonl', import.meta.url);
  const rows = readFileSync(file, 'utf8').trim().split('\n').map(line => JSON.parse(line));
  const catalogue = /catalog|목록|카탈로그|カタログ|書單|館藏|目錄/iu;
  for (const model of models) {
    const batch = rows.filter(row => row.model === model);
    assert.equal(batch.length, 16);
    const nano = model === 'gpt-5.4-nano';
    let notices = 0;
    for (const row of batch) {
      const usage = {
        prompt_tokens: row.input, completion_tokens: row.output,
        prompt_tokens_details: { cached_tokens: row.cached },
      };
      assert.equal(tokenCost(model, usage).estimated_micro_usd, row.estimated_micro_usd);
      const events = [...row.answer].map(content => ({choices:[{delta:{content}}]}));
      events.push({choices:[{finish_reason:'stop'}]}, {usage});
      const stream = new Response(events.map(event => 'data: '+JSON.stringify(event)+'\n\n').join('')).body;
      let visible = '';
      const result = await consume(stream, [], delta => visible += delta, nano ? row.locale : undefined);
      assert.equal(result.answer, visible);
      assert.deepEqual(result.usage, usage);
      if (nano) {
        assert.ok(isGreeting(row.text, row.locale));
        assert.ok(visible.trim() && !catalogue.test(visible));
        assert.ok((visible.match(/[?？]/gu) ?? []).length <= 1);
      } else {
        assert.equal(visible, row.answer);
      }
      if (catalogue.test(visible)) notices++;
      if (process.argv.includes('--answers')) console.log(row.locale, visible);
    }
    function median(key) {
      const values = batch.map(row => row[key]).sort((a,b) => a-b);
      return (values[7] + values[8]) / 2;
    }
    const sum = key => batch.reduce((total,row) => total + row[key], 0);
    console.log(model, {requests:batch.length, input:sum('input'), output:sum('output'),
      microUSD:sum('estimated_micro_usd'), firstMedian:median('first_ms'), totalMedian:median('total_ms'),
      noticesBefore:batch.filter(row=>catalogue.test(row.answer)).length, noticesAfter:notices});
  }
}
if (!process.argv.includes('--live')) {
  await replay();
  process.exit(0);
}

const key = process.env.OPENAI_API_KEY ??
  util.parseEnv(readFileSync(new URL('../../.env', import.meta.url), 'utf8')).OPENAI_API_KEY;
if (!key) throw Error('Missing OPENAI_API_KEY');
for (let round = 0; round < 2; round++) {
  for (const [i, [locale, text]] of samples.entries()) {
    assert.ok(isGreeting(text, locale));
    const order = (i + round) % 2 ? [...models].reverse() : models;
    for (const model of order) {
      const request = payload(model, locale, text, [], '', []);
      const start = performance.now();
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify(request), signal: AbortSignal.timeout(30000), redirect: 'error',
      });
      if (!response.ok) throw Error('OpenAI HTTP ' + response.status);
      let first;
      const { answer, usage } = await consume(response.body, [], () => {
        first ??= performance.now();
      });
      const end = performance.now();
      assert.ok(first && tokenCost(model, usage));
      console.log(JSON.stringify({
        round: round + 1, model, locale, text, answer,
        first_ms: Math.round(first - start), total_ms: Math.round(end - start),
        ...tokenCost(model, usage),
      }));
    }
  }
}
