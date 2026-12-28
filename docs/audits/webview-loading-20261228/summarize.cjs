// Run from the repository root with Node. Times are in milliseconds.
const assert = require('node:assert/strict');
const { dev, rows, active } = require('./results.json');
assert.equal(dev, false);
assert.equal(active, null);
assert.equal(rows.length, 40);

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const i = Math.floor(sorted.length / 2);
  return (sorted[i] + sorted[sorted.length - 1 - i]) / 2;
}

const visible = r => Math.max(r.appEnd, r.webReady);
const second = r => Math.max(0, r.bookEnd - Math.max(r.appEnd, r.bookStart));
const summary = [];
for (const screen of ['village', 'library']) {
  const groups = [0, 1].map(variant => rows.filter(r => r.screen === screen && r.variant === variant));
  for (const [variant, group] of groups.entries()) {
    assert.deepEqual(group.map(r => r.pair), [1,2,3,4,5,6,7,8,9,10]);
    for (const r of group) {
      assert(!r.timeout && !r.error && !r.httpError);
      assert(0 <= r.appStart && r.appStart <= r.appEnd);
      assert(r.load <= visible(r));
      assert(r.bookStart <= r.bookEnd && r.bookEnd <= r.webReady);
      if (screen === 'village') assert(r.ready <= r.connected && r.connected <= r.webReady);
      if (variant) assert.equal(second(r), 0);
    }
    const mid = fn => median(group.map(fn));
    summary.push({
      screen, variant: variant ? 'after' : 'before', n: group.length,
      total: mid(visible), min: Math.min(...group.map(visible)), max: Math.max(...group.map(visible)),
      second: mid(second), occurrences: group.filter(r => second(r) > 0).length,
      revealLag: mid(r => visible(r) - r.webReady),
      webviewLoad: mid(r => r.load), webReady: mid(r => r.webReady),
      ...(screen === 'village' && { handshake: mid(r => r.connected - r.ready), layout: mid(r => r.webReady - r.connected) }),
    });
  }
  const paired = groups[1].map((r, i) => visible(r) - visible(groups[0][i]));
  console.log(screen, 'median paired change (after minus before)', median(paired), 'ms');
}
console.table(summary);
