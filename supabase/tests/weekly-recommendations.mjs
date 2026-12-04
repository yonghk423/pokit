import test from 'node:test';
import assert from 'node:assert/strict';
import { weeklyPicks } from '../functions/daily-recommendation/weekly.ts';

test('regional weekly recommendations reuse one batch, exclude out-of-region places and fetch eight Korean chart feeds', async t => {
  let days, aiCalls = 0, chartCalls = 0;
  const start = '2026-11-30';
  const db = {
    rpc: (_, args) => { assert.equal(args.p_locale, 'ko:서울'); return {single: async () => ({data:{ start_day:start, days, owned:!days, lease:'lease' }})}; },
    from: () => ({update: value => {
      const query = {eq: () => query, single: async () => {days=value.days; return {};}, select: () => query};
      return query;
    }}),
  };
  t.mock.method(globalThis,'fetch', async (url, init) => {
    if (!String(url).includes('api.openai.com')) {
      chartCalls++;
      return Response.json({items:[{title:'도서 '+chartCalls,itemId:chartCalls,author:'작가'}]});
    }
    aiCalls++;
    assert.equal(JSON.parse(JSON.parse(init.body).input).region, '서울');
    const week = Array.from({length:7}, (_,i)=>({prompt:{name:'글감 '+i,reason:'글감 설명'},place:{name:'장소 '+i,reason:'장소 설명',area:i === 6 ? '부산광역시' : '서울특별시 종로구',url:'https://example.com/venue/'+i}}));
    for (const [i, day] of week.entries()) {
      day.restaurant = {...day.place, name:'식당 '+i, url:'https://example.com/restaurant/'+i};
      day.cafe = {...day.place, name:'카페 '+i, url:'https://example.com/cafe/'+i};
    }
    return Response.json({status:'completed', output:[{type:'web_search_call',action:{sources:week.flatMap(x=>[x.place,x.restaurant,x.cafe].map(v=>({url:v.url})))}},
      {type:'message',content:[{type:'output_text',text:JSON.stringify({days:week})}]}]});
  });
  const books = new Set();
  for(let i=0;i<7;i++) {
    const day = new Date(Date.parse(start)+86400000*i).toISOString().slice(0,10);
    const picks=await weeklyPicks(db,'user','ko',day,[],'test',undefined,'서울');
    assert.equal(picks[0].name,'글감 '+i);
    assert.equal(picks.find(p => p.category === 'nearby_place')?.name, i === 6 ? undefined : '장소 '+i);
    assert.equal(picks.find(p => p.category === 'restaurant')?.name, i === 6 ? undefined : '식당 '+i);
    assert.equal(picks.find(p => p.category === 'cafe')?.name, i === 6 ? undefined : '카페 '+i);
    books.add(picks.find(p => p.category === 'season_book')?.url);
  }
  assert.equal(books.size,7);
  assert.equal(aiCalls,1);
  assert.equal(chartCalls,8);
});

test('daily requests and next-week prefetch read the same revision of regional weekly content', async () => {
  const scopes = [];
  const jobs = [];
  const db = {
    rpc: (_, args) => {
      scopes.push([args.p_locale, args.p_day]);
      const start = args.p_day === '2026-12-07' ? args.p_day : '2026-11-30';
      return {single: async () => ({data: {start_day: start, days: Array.from({length:7}, () => [{name:args.p_locale}])}})};
    },
  };
  for (const revision of [1, 2]) {
    const picks = await weeklyPicks(db, 'user', 'ko', '2026-12-06', [], 'test', task => jobs.push(task), '서울', revision);
    assert.equal(picks[0].name, 'ko:서울:v' + revision);
  }
  await Promise.all(jobs);
  assert.deepEqual(scopes, [
    ['ko:서울:v1','2026-12-06'], ['ko:서울:v1','2026-12-07'],
    ['ko:서울:v2','2026-12-06'], ['ko:서울:v2','2026-12-07'],
  ]);
});
