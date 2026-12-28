const assert = require('node:assert/strict');
const {dev, rows, active} = require('./results.json');
assert.equal(dev, false);
assert.equal(active, null);
assert.equal(rows.length, 60);
const firstScreen = r => Math.max(r.appEnd, r.webReady);
const finish = r => Math.max(firstScreen(r), r.results ?? 0);
const second = r => Math.max(0, r.bookEnd - Math.max(r.appEnd, r.bookStart));
const api = r => r.profile.requests.filter(([name]) => name === 'search' || name === 'posts');
const fonts = r => r.profile.requests.filter(([name]) => name === 'bookFont');
function median(values) {
  const sorted = [...values].sort((a,b) => a-b);
  const middle = Math.floor(sorted.length/2);
  return (sorted[middle] + sorted[sorted.length-1-middle])/2;
}
function percentile(values, p) {
  return [...values].sort((a,b) => a-b)[Math.ceil(p*values.length)-1];
}
const table = [];
const differences = [];
for (const screen of ['village', 'library', 'search']) {
  const groups = [0,1].map(version => rows.filter(r => r.screen === screen && r.variant === version));
  for (const [variant, group] of groups.entries()) {
    assert.deepEqual(group.map(r => r.pair), [1,2,3,4,5,6,7,8,9,10]);
    for (const r of group) {
      assert(!r.timeout && !r.httpError && !r.error, JSON.stringify(r));
      assert(r.appStart <= r.appEnd && r.bookStart <= r.bookEnd && r.bookEnd <= r.webReady);
      assert(r.load <= firstScreen(r));
      assert.equal(second(r),0);
      if (screen === 'village') assert(r.ready <= r.connected && r.connected <= r.webReady);
      if (screen === 'search') assert(r.results >= r.webReady);
      assert.equal(api(r).length, screen === 'library' ? 0 : 1);
      if (screen !== 'library') {
        assert.equal(api(r)[0][0], screen === 'search' ? 'search' : 'posts');
        assert(api(r)[0][1] <= api(r)[0][2]);
      }
      if (screen === 'village') assert.equal(fonts(r).length, 1);
    }
    const mid = f => median(group.map(f));
    table.push({
      screen, version: variant ? 'optimized' : 'unified',
      firstScreen: mid(firstScreen), p50: mid(finish),
      p75: percentile(group.map(finish),0.75), p90: percentile(group.map(finish),0.9),
      secondLoaders: group.filter(r => second(r)>0).length,
      ...(screen !== 'library' && {
        apiAfterDocument: mid(r => api(r)[0][1] - r.profile.doc),
        beforeJSFinished: group.filter(r => api(r)[0][1] < r.profile.lastJS).length,
        elapsedAPI: mid(r => api(r)[0][2] - api(r)[0][1]),
      }),
      ...(screen === 'village' && {
        responseAfterDocument: mid(r => api(r)[0][2] - r.profile.doc),
        fontAfterDocument: mid(r => fonts(r)[0][1] - r.profile.doc),
        appLoad: mid(r => r.load),
        readyToScreen: mid(r => firstScreen(r) - r.ready),
        bridge: mid(r => r.connected - r.ready),
        render: mid(r => r.webReady - r.connected),
      }),
    });
  }
  const [a,b] = groups.map(g=>median(g.map(finish)));
  const paired = groups[0].map((r,i)=>finish(r)-finish(groups[1][i]));
  differences.push({screen, savedMs:a-b, savedPercent:+((1-b/a)*100).toFixed(1),
    pairedMedianSaved:median(paired), fasterPairs:paired.filter(d=>d>0).length});
}
console.table(table);
console.table(differences);
