// node summarize.cjs [--json] · no external dependencies.
const assert = require('node:assert/strict');

const median = values => {
  const s = [...values].sort((a, b) => a - b);
  assert(s.length > 0 && s.every(Number.isFinite));
  return (s[Math.floor((s.length - 1) / 2)] + s[Math.floor(s.length / 2)]) / 2;
};
const p90 = values => [...values].sort((a, b) => a - b)[Math.ceil(values.length * 0.9) - 1];
const mib = 1024 * 1024;
const total = row => (row[1] + row[2] + row[3] + row[4]) / mib;
const sumWeb = row => (row[2] + row[3] + row[4]) / mib;
const round = n => Math.round(n * 10) / 10;

function trial({name, times: t, touches, frames, feedCount, sameView, memory}) {
  const [first, library, back] = [0, 2, 4].map(i => touches[i][0]);
  assert(first === 0 && touches.length === 6 && frames.length === 2 && sameView);
  assert.deepEqual(feedCount, [1, 1]);
  assert(t.route.length === 4 && t.press.length === 3);
  assert(t.preload.length === (name.startsWith('P') ? 1 : 0));
  assert(t.preload.length ? t.preload[0] < first : t.mount[0] >= first);
  for (const key of ['mount', 'doc', 'guestRequest', 'ready', 'connected', 'painted']) {
    assert.equal(t[key].length, 1, name + ' ' + key);
  }
  assert(t.doc[0] < t.guestRequest[0] && t.connected[0] <= t.painted[0]);
  assert(t.painted[0] <= frames[0] && frames[0] < library && library < back);
  assert(t.inspect.length === 2 && t.shown.length === 2);
  for (const [i, start] of [first, library, back].entries()) {
    assert(t.press[i] >= start && t.route[i + 1] >= start);
    assert(touches[i * 2 + 1][0] >= start);
  }
  for (const [i, start] of [first, back].entries()) {
    assert(start < t.inspect[i] && t.inspect[i] <= frames[i] && frames[i] <= t.shown[i] + 1);
  }
  assert(memory.every(row => row.length === 6 && row[1] > 0 && row.slice(1).every(v => v >= 0)));
  const samples = (lo, hi) => {
    const window = memory.filter(([time]) => lo <= time && time < hi);
    assert(window.length >= 2, name + ' ' + lo);
    return window;
  };
  const before = samples(-800, 0);
  const shown = samples(frames[0] + 250, frames[0] + 1050);
  const retained = samples(back - 800, back);
  const returned = samples(frames[1] + 250, frames[1] + 1050);
  return {
    name,
    dwell: -t.home[0],
    lead: t.preload.length ? -t.preload[0] : 0,
    doc: t.doc[0],
    ready: t.painted[0],
    select: t.route[1],
    first: frames[0],
    afterRelease: frames[0] - touches[1][0],
    homeToFirst: frames[0] - t.home[0],
    away: back - library,
    back: frames[1] - back,
    afterReturnRelease: frames[1] - touches[5][0],
    priorApp: median(before.map(s => s[1] / mib)),
    priorWeb: median(before.map(sumWeb)),
    prior: median(before.map(total)),
    shown: median(shown.map(total)),
    retained: median(retained.map(total)),
    returned: median(returned.map(total)),
    peak: Math.max(...memory.map(total)),
    minSamples: Math.min(before.length, shown.length, retained.length, returned.length),
  };
}

function compare(rows, pairs = 10) {
  const order = [];
  for (let n = 1; n <= pairs; n++) {
    for (const key of n % 2 ? 'BP' : 'PB') order.push(key + String(n).padStart(2, '0'));
  }
  assert.deepEqual(rows.map(r => r.name), order);
  const runs = rows.map(trial);
  const before = runs.filter(r => r.name.startsWith('B'));
  const after = runs.filter(r => r.name.startsWith('P'));
  const stats = {};
  for (const key of Object.keys(runs[0]).slice(1)) {
    const a = before.map(r => r[key]);
    const b = after.map(r => r[key]);
    const delta = b.map((v, i) => v - a[i]);
    stats[key] = {
      before: round(median(a)), after: round(median(b)),
      change: round(median(b) - median(a)),
      pairedChange: round(median(delta)),
      lower: delta.filter(d => d < 0).length,
      p90Before: round(p90(a)), p90After: round(p90(b)),
      savedPct: ['first', 'back', 'afterRelease', 'afterReturnRelease', 'homeToFirst'].includes(key)
        ? round(100 * (1 - median(b) / median(a))) : null,
    };
  }
  return {
    stats, runs,
    startedBeforeTouch: after.filter(r => r.doc < 0).length,
    finishedBeforeTouch: after.filter(r => r.ready < 0).length,
  };
}
module.exports = {compare, trial};
if (require.main === module) {
  const result = compare(require('./results.json').rows);
  if (process.argv.includes('--json')) console.log(JSON.stringify(result));
  else if (process.argv.includes('--csv')) {
    const fields = [
      ['dwell', '홈 체류(ms)'], ['lead', '터치 전 사전 로딩 시간(ms)'],
      ['select', '탭 선택(ms)'], ['first', '첫 터치부터 표시(ms)'],
      ['afterRelease', '첫 터치 종료부터 표시(ms)'], ['away', '서재 왕복 터치 간격(ms)'],
      ['back', '복귀 터치부터 표시(ms)'], ['afterReturnRelease', '복귀 터치 종료부터 표시(ms)'],
      ['priorApp', '첫 터치 전 앱(MiB)'], ['priorWeb', '첫 터치 전 WebKit(MiB)'],
      ['prior', '첫 터치 전 합계(MiB)'], ['shown', '첫 표시 후 합계(MiB)'],
      ['retained', '서재 체류 합계(MiB)'], ['returned', '복귀 후 합계(MiB)'],
      ['peak', '관측 최고 합계(MiB)'],
    ];
    console.log('\uFEFF' + ['실행 순서', '쌍', '조건', ...fields.map(f => f[1]), '터치 전 준비 완료'].join(','));
    result.runs.forEach((r, i) => console.log([
      i + 1, Number(r.name.slice(1)), r.name.startsWith('B') ? '기본' : '사전 로딩',
      ...fields.map(([key]) => round(r[key])), r.ready < 0 ? '예' : '아니요',
    ].join(',')));
  }
  else {
    console.table(result.stats);
    console.log('Document started / ready before touch', result.startedBeforeTouch, result.finishedBeforeTouch);
  }
}
