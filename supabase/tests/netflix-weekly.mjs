import test from 'node:test';
import assert from 'node:assert/strict';
import { charts, weeklyNetflix } from '../functions/daily-recommendation/netflixWeekly.ts';
import { chartWeek } from '../functions/daily-recommendation/netflixChartWeek.ts';

test('global chart week changes Wednesday at 09:00 KST', () => {
  assert.equal(chartWeek(new Date('2026-12-08T23:59:59Z')), '2026-11-29');
  assert.equal(chartWeek(new Date('2026-12-09T00:00:00Z')), '2026-12-06');
});

test('generates one multilingual weekly bundle, excludes last week and uses official video IDs', async t => {
  const week = chartWeek(new Date());
  let calls = 0;
  t.mock.method(globalThis,'fetch',async (url,opts) => {
    if (url.includes('openai.com')) {
      calls++;
      const pool = JSON.parse(JSON.parse(opts.body).input);
      assert.equal(pool.length,19);
      assert.ok(!pool.some(p=>p.title==='Title 0'));
      const choices = [0,1,2,3,4,5,6].map(index=>({index,reason:{ko:'설명',en:'Reason',ja:'理由','zh-TW':'原因'}}));
      return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({choices})}]}]});
    }
    if (url.endsWith('.tsv')) return new Response(['week\tcategory\tweekly_rank\tshow_title\tseason_title',
      ...charts.flatMap(([category],c)=>Array.from({length:5},(_,i)=>[week,category,i+1,'Title '+(5*c+i),'N/A'].join('\t')))].join('\n'));
    const c = charts.findIndex(([,path])=>url==='https://www.netflix.com/tudum/top10'+path);
    return new Response(Array.from({length:5},(_,i)=>'"top10Video":{"__typename":"Top10PulseVideo","title":"Title '+(5*c+i)+'","videoId":'+(100+5*c+i)+'}').join('\n'));
  });
  const generate=()=>weeklyNetflix('test',async()=>{},7,['https://www.netflix.com/title/100']);
  const first=await generate();
  assert.equal(first.picks.length,7);
  assert.equal(first.picks[0].url,'https://www.netflix.com/title/101');
  assert.equal(calls,1);
});
