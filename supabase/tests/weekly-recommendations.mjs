import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDailyPlaces } from '../functions/daily-recommendation/dailyPlaces.ts';

test('generates one day of regional recommendations without a result database', async t => {
  let aiCalls = 0, chartCalls = 0;
  t.mock.method(globalThis,'fetch', async (url, init) => {
    if (!String(url).includes('api.openai.com')) {
      chartCalls++;
      return Response.json({items:[{title:'도서 '+chartCalls,itemId:chartCalls,author:'작가'}]});
    }
    aiCalls++;
    assert.equal(JSON.parse(JSON.parse(init.body).input).region, '서울');
    const venue = { name:'미술관', reason:'지역 전시', area:'서울특별시 종로구', url:'https://example.com/venue/1' };
    const content = {prompt:{name:'오늘의 글감',reason:'글감 설명'}, place:venue,
      restaurant:{...venue,name:'식당',url:'https://example.com/restaurant/1'},
      cafe:{...venue,name:'카페',area:'부산광역시',url:'https://example.com/cafe/1'}};
    return Response.json({status:'completed', output:[{type:'web_search_call',action:{
      sources:[content.place,content.restaurant,content.cafe].map(v=>({url:v.url}))}},
      {type:'message',content:[{type:'output_text',text:JSON.stringify(content)}]}]});
  });
  const picks = await generateDailyPlaces('2026-12-04','user','ko',[],'test','서울');
  assert.deepEqual(picks.map(p => p.category), ['daily_prompt','nearby_place','restaurant','season_book']);
  assert.equal(aiCalls,1);
  assert.equal(chartCalls,8);
});
