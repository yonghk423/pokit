import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDailyPlaces } from '../functions/daily-recommendation/dailyPlaces.ts';

for (const ranked of [false, true]) {
  test(ranked ? 'keeps the official field rank on the selected recommendation' : 'generates regional recommendations without a result database', async t => {
    let aiCalls = 0, chartCalls = 0;
    t.mock.method(globalThis,'fetch', async (url, init) => {
      if (!String(url).includes('api.openai.com')) {
        chartCalls++;
        if (ranked) {
          assert.equal(init.headers['X-Api-Key'], 'test-yes24');
          assert.equal(new URL(url).pathname, '/v1/category/bestseller');
          const items = new URL(url).searchParams.get('categoryId') === '001001046' ? [
            { title: '순위 없는 책', itemId: 1 },
            { title: '추천 소설', itemId: 2, sortOrder: 3,
              contentDetail: { bookIntroduction: '<b>*** 올해의 작가 ***</b><br>&ldquo;새로운 이야기&rdquo;' } },
          ] : [];
          return Response.json({ success: true, data: { items } });
        }
        return Response.json({items:[{title:'도서 '+chartCalls,itemId:chartCalls,author:'작가'}]});
      }
      aiCalls++;
      assert.equal(JSON.parse(JSON.parse(init.body).input).region, '서울');
      const venue = { name:'미술관', reason:'지역 전시', area:'서울특별시 종로구', url:'https://example.com/venue/1' };
      const content = {prompt:{name:'오늘의 글감',reason:'글감 설명'}, attractions:[venue],
        restaurant:{...venue,name:'식당',url:'https://example.com/restaurant/1'},
        cafe:{...venue,name:'카페',area:'부산광역시',url:'https://example.com/cafe/1'}};
      return Response.json({status:'completed', output:[{type:'web_search_call',action:{
        sources:[venue,content.restaurant,content.cafe].map(v=>({url:v.url}))}},
        {type:'message',content:[{type:'output_text',text:JSON.stringify(content)}]}]});
    });
    const picks = await generateDailyPlaces('2026-12-04','user','ko',[],'test','서울',undefined,{ yes24ApiKey: ranked ? 'test-yes24' : undefined });
    assert.deepEqual(picks.map(p => p.category), ['daily_prompt','nearby_place','restaurant','season_book']);
    assert.equal(aiCalls,1);
    assert.equal(chartCalls, ranked ? 6 : 8);
    assert.deepEqual(picks.at(-1).bookChartPosition, ranked ? { field: '소설/시/희곡', rank: 3 } : undefined);
    if (ranked) assert.equal(picks.at(-1).reason, '올해의 작가 “새로운 이야기”');
  });
}
