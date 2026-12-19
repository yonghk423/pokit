import { preparePlans } from '../functions/daily-recommendation/planRefresh.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readResult,
  requestBody,
  resolveTargetDay,
  eventsInWeek,
} from '../functions/daily-recommendation/recommend.ts';
const events = [{ date: '2026-11-29', title: '둘이 성수에서 저녁' }];
const link = 'https://app.catchtable.co.kr/ct/shop/example';
function parse(category, url, source = url) {
  const pick = {
    category,
    eventIndex: 0,
    name: '예시',
    reason: '두 분이 코스를 즐겨 보세요.',
    url,
  };
  return readResult({
    status: 'completed',
    output: [
      { type: 'web_search_call', action: { sources: [{ url: source }] } },
      {
        type: 'message',
        content: [{ type: 'output_text', text: JSON.stringify(pick) }],
      },
    ],
  }, events);
}
test('the recommendation week includes Monday through Sunday across New Year', () => {
  const input = ['2026-12-27', '2026-12-28', '2026-12-31', '2027-01-03', '2027-01-04'].map(
    (date) => ({ ...events[0], date }),
  );
  for (const day of ['2026-12-28', '2026-12-31', '2027-01-03']) {
    assert.deepEqual(eventsInWeek(input, day).map(e => e.date), ['2026-12-28', '2026-12-31', '2027-01-03']);
  }
  assert.throws(() =>
    eventsInWeek([{ title: '생일', date: '2026-11-31' }], events[0].date)
  );
});
test('a single sourced detail for each supported event', () => {
  for (const category of ['anniversary', 'friend_meal']) {
    assert.equal(parse(category, link).url, link);
  }
  for (const url of [
    'https://shinsegaemall.ssg.com/item/itemView.ssg?itemId=1000012345678',
    'https://www.thehyundai.com/front/pda/itemPtc.thd?slitmCd=40A1234567',
    'https://www.lotteon.com/p/product/LO1234567890',
    'https://www.lotteshopping.com/product/productDetail?prdNo=1',
    'https://www.galleria.co.kr/goods/initDetailGoods.action?goods_no=1',
    'https://www.coupang.com/vp/products/123456789',
    'https://gift.kakao.com/product/12345678',
  ]) {
    assert.equal(parse('birthday', url).url, url);
  }
});
test('reject invented URLs, search pages, lookalike hosts and category mismatch', () => {
  assert.equal(parse('anniversary', link, link + '/other'), null);
  for (
    const url of [
      'https://app.catchtable.co.kr/search/test',
      'https://app.catchtable.co.kr.example.org/ct/shop/a',
    ]
  ) {
    assert.equal(parse('anniversary', url), null);
  }
  assert.equal(parse('birthday', link), null);
  assert.equal(parse('birthday', 'https://www.yes24.com/product/goods/1'), null);
  assert.equal(parse('birthday', 'https://smartstore.naver.com/teashop/products/16968'), null);
  assert.equal(parse('birthday', 'https://brand.naver.com/teashop/products/16968'), null);
  assert.equal(parse('birthday', 'https://www.ssg.com/item/itemView.ssg?itemId=1000012345678'), null);
  assert.equal(parse('birthday', 'https://department.ssg.com/item/itemView.ssg?itemId=1000012345678'), null);
  assert.equal(parse('none', ''), null);
});
test('overseas gifts and meals use local pages instead of Korean shops', () => {
  const read = (locale, category, url) => readResult({
    status: 'completed',
    output: [
      { type: 'web_search_call', action: { sources: [{ url }] } },
      { type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ category, eventIndex: 0, name: '예시', reason: '이 일정이 있는 날 준비할 수 있어요.', url }) }] },
    ],
  }, events, [], [], locale);
  const amazon = 'https://www.amazon.com/dp/B0C1234567';
  const japan = 'https://www.amazon.co.jp/dp/B0C1234567';
  const opentable = 'https://www.opentable.com/r/example-grill';
  const tabelog = 'https://tabelog.com/tokyo/A1303/A130301/13201234/';
  const momo = 'https://www.momoshop.com.tw/goods/GoodsDetail.jsp?i_code=1';
  const inlinePage = 'https://inline.app/booking/example-grill';
  assert.equal(read('en', 'birthday', 'https://www.yes24.com/product/goods/1'), null);
  assert.equal(read('en', 'birthday', 'https://smartstore.naver.com/teashop/products/16968'), null);
  assert.equal(read('en', 'anniversary', link), null);
  assert.equal(read('en', 'birthday', amazon).url, amazon);
  assert.equal(read('en', 'anniversary', opentable).url, opentable);
  assert.equal(read('ja', 'birthday', amazon), null);
  assert.equal(read('ja', 'birthday', japan).url, japan);
  assert.equal(read('ja', 'friend_meal', tabelog).url, tabelog);
  assert.equal(read('zh-TW', 'birthday', momo).url, momo);
  assert.equal(read('zh-TW', 'anniversary', inlinePage).url, inlinePage);
  assert.equal(read('zh-TW', 'anniversary', link), null);
  assert.match(requestBody(events, events[0].date, [], [], 'en').instructions, /Amazon\.com/);
  assert.doesNotMatch(requestBody(events, events[0].date, [], [], 'ja').instructions, /Catchtable shop/);
});
test('one search budget and bounded input history sent as data', () => {
  const body = requestBody(events, events[0].date, ['지난 식당']);
  assert.equal(body.max_tool_calls, 3);
  assert.deepEqual(JSON.parse(body.input).recent, ['지난 식당']);
});

test('celebration events keep a gift or place link and reject linkless prep', async () => {
  const {validateEventPick, celebrationEvent} = await import('../functions/daily-recommendation/recommend.ts');
  assert.equal(celebrationEvent('엄마 생신 가족 모임'), true);
  assert.equal(celebrationEvent('케이크 픽업'), false);
  const prep = {eventIndex: 0, category: 'event_prep', name: '생신 카드 준비', reason: '미리 준비해 두세요.', url: null};
  const gift = {
    eventIndex: 0,
    category: 'birthday',
    name: '배 향 티백',
    reason: '배 향이 나요.',
    url: 'https://shinsegaemall.ssg.com/item/itemView.ssg?itemId=1000012345678',
  };
  const dinner = {
    eventIndex: 0,
    category: 'anniversary',
    name: '예시 비스트로',
    reason: '가족이 모이기 좋아요.',
    url: link,
    venueArea: '서울 성수',
  };
  const sourced = [{type: 'web_search_call', action: {sources: [{url: gift.url}, {url: link}]}}];
  const celebration = [{date: '2026-11-29', title: '엄마 생신 가족 모임', important: true, nearbyArea: '서울 성수'}];
  const ordinary = [{date: '2026-11-29', title: '발표 준비', important: true}];
  assert.equal(validateEventPick(prep, [], celebration, [], []), null);
  assert.equal(validateEventPick(gift, sourced, celebration, [], []).url, gift.url);
  assert.equal(validateEventPick(dinner, sourced, celebration, [], []).url, link);
  assert.equal(validateEventPick(prep, [], ordinary, [], []).category, 'event_prep');
  assert.match(requestBody(celebration, '2026-11-29', []).instructions, /BOTH a sourced gift/);
});

test('structured conditions: reject bad limits, compare per person and group budgets, require evidence for walking and exclusions', () => {
  const pick = {
    category: 'friend_meal',
    eventIndex: 0,
    name: '예시',
    reason: '국수를 드셔 보세요.',
    url: link,
    mealKrw: 8000,
    evidenceUrl: link,
    walkSourceUrl: link,
    walkMinutes: 12,
  };
  const payload = {
    status: 'completed',
    output: [
      { type: 'web_search_call', action: { sources: [{ url: link }] } },
      {
        type: 'message',
        content: [{ type: 'output_text', text: JSON.stringify(pick) }],
      },
    ],
  };
  const withPrefs = (preferences) =>
    eventsInWeek([{ ...events[0], preferences }], events[0].date);
  assert.throws(() =>
    withPrefs({ budget: { krw: -1, basis: 'total', people: 2 } })
  );
  const run = (preferences) => readResult(payload, withPrefs(preferences));
  assert.ok(run({ budget: { krw: 10000, basis: 'perPerson', people: 2 } }));
  assert.equal(
    run({ budget: { krw: 10000, basis: 'total', people: 2 } }),
    null,
  );
  assert.ok(run({ budget: { krw: 16000, basis: 'total', people: 2 } }));
  assert.equal(
    run({ travel: { area: '서울 인사동', maxWalkMinutes: 10 } }),
    null,
  );
  assert.equal(run({ excludes: ['땅콩'] }), null);
});

test('next book: wishlist first, then search excluding owned works and recent recommendations', async t => {
  const {bookChoices,parseShelf} = await import('../functions/daily-recommendation/books.ts');
  const requests=[];
  const data = {items:[
    {itemId:1,title:'읽은 책',author:'작가'},
    {itemId:2,title:'읽는 책',author:'작가'},
    {itemId:3,title:'지난 추천',author:'작가'},
    {itemId:4,title:'새 책',author:'작가'},
  ]};
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    requests.push(String(url));
    if(String(url).startsWith('https://www.pokitstory.com/')) return Response.json(data);
    throw Error('Candidate lookup must not call AI');
  });
  const shelf={finishedId:'a',completedAt:1,books:[{id:'a',title:'읽은 책',author:'작가',status:'done'},{id:'b',title:'읽는 책',author:'작가',status:'reading'}]};
  assert.throws(()=>parseShelf({...shelf,finishedId:'b'}));
  const wanted={id:'my:book',title:'찜한 책',author:'작가',status:'want'};
  const local=await bookChoices(parseShelf({...shelf,books:[...shelf.books,wanted]}),[]);
  assert.equal(requests.length,0);
  assert.equal(local.candidates[0].url,'pokit://library?bookId=my%3Abook');
  const outside=await bookChoices(parseShelf(shelf),['지난 추천']);
  assert.equal(outside.candidates[0].url,'https://www.yes24.com/product/goods/4');
  assert.equal(outside.candidates[0].title,'새 책');
  const repeated = await bookChoices(parseShelf(shelf), ['읽은 책', '읽는 책', '지난 추천', '새 책']);
  assert.equal(repeated.candidates[0].title, '지난 추천');
});

test('one request returns starred and unstarred events plus one hobby, ignoring model duplicates', async t=>{
  const {generateDailyBatch,recentDiary}=await import('../functions/daily-recommendation/batch.ts');
  const day='2026-11-29';
  const events=[{date:day,title:'생신',important:true},{date:day,title:'기념일',important:true},{date:day,title:'친구 만남'}];
  const gift={eventIndex:0,category:'birthday',name:'배 향 티백',reason:'배 향이 나요.',url:'https://shinsegaemall.ssg.com/item/itemView.ssg?itemId=1000012345678'};
  const birthdayMeal={eventIndex:0,category:'anniversary',name:'생신 식당',reason:'가족이 모이기 좋아요.',url:'https://app.catchtable.co.kr/ct/shop/birthday_bistro',venueArea:'성수'};
  const dinner={eventIndex:1,category:'anniversary',name:'예시 비스트로',reason:'성수에서 만나요.',url:'https://app.catchtable.co.kr/ct/shop/example_bistro',venueArea:'성수'};
  const anniversaryGift={eventIndex:1,category:'birthday',name:'꽃다발',reason:'기념일에 좋아요.',url:'https://gift.kakao.com/product/123'};
  const friend={...dinner,category:'friend_meal',eventIndex:2};
  let calls=0;
  t.mock.method(globalThis,'fetch',async()=>{
    calls++;
    return Response.json({status:'completed',output:[{type:'web_search_call',action:{sources:[{url:gift.url},{url:birthdayMeal.url},{url:dinner.url},{url:anniversaryGift.url}]}},{type:'message',content:[{type:'output_text',text:JSON.stringify({
      events:[gift,gift,birthdayMeal,dinner,anniversaryGift,friend],leisure:{kind:'diary',index:0,name:'공원 산책',reason:'주말에 걸어 보세요.'}
    })}]}]});
  });
  const diaries=recentDiary([{date:day,text:'공원에 가고 싶다'},{date:'2026-10-01',text:'오래된 메모'}],day);
  assert.equal(diaries.length,1);
  const result=await generateDailyBatch(events,day,[],undefined,diaries,'test');
  assert.equal(calls,1);
  assert.deepEqual(result.map(r=>r.category),['birthday','anniversary','birthday','anniversary','friend_meal','diary']);
  assert.deepEqual(result.slice(0,4).map(r=>r.event.title),['생신','생신','기념일','기념일']);
});

test('meal location uses meeting place before consented area and drops unrelated venues', async () => {
  const {validateEventPick} = await import('../functions/daily-recommendation/recommend.ts');
  const pick = {eventIndex:0, category:'friend_meal', name:'예시 파스타', reason:'파스타를 즐겨 보세요.', url:'https://app.catchtable.co.kr/ct/shop/example', venueArea:'서울 성수'};
  const sourced = [{type:'web_search_call', action:{sources:[{url:pick.url}]}}];
  const check = (entry, titleArea='') => validateEventPick({...pick,titleArea},sourced,[{date:'2026-11-29',title:'친구랑 저녁',nearbyArea:'부산',...entry}],[],[]);
  assert.equal(check({}),null);
  assert.equal(check({nearbyArea:''}),null);
  assert.ok(check({location:'성수'}));
  assert.ok(check({title:'성수에서 친구랑 저녁'},'성수'));
  assert.equal(check({location:'서울 강남'}),null);
  assert.ok(check({nearbyArea:'서울 성수'}));
});

test('target day allows only KST today or tomorrow, and omits web search without events', () => {
  const kstNoon = Date.parse('2026-11-30T03:00:00Z');
  assert.equal(resolveTargetDay(undefined, kstNoon), '2026-11-30');
  assert.equal(resolveTargetDay('2026-11-30', kstNoon), '2026-11-30');
  assert.equal(resolveTargetDay('2026-12-01', kstNoon), '2026-12-01');
  assert.throws(() => resolveTargetDay('2026-11-29', kstNoon));
  assert.throws(() => resolveTargetDay('2026-12-02', kstNoon));
  assert.throws(() => resolveTargetDay('invalid', kstNoon));
  const sundayInSeattle = Date.parse('2026-11-30T04:00:00Z');
  assert.equal(resolveTargetDay(undefined, sundayInSeattle, -480), '2026-11-29');
  assert.equal(resolveTargetDay('2026-11-30', sundayInSeattle, -480), '2026-11-30');
  assert.throws(() => resolveTargetDay('2026-12-01', sundayInSeattle, -480));
  assert.throws(() => resolveTargetDay(undefined, sundayInSeattle, 1440));
  const withoutEvents = requestBody([], '2026-11-30', []);
  assert.equal('tools' in withoutEvents, false);
  assert.equal('max_tool_calls' in withoutEvents, false);
});

test('no personal data: prompt, season idea, book, and sourced restaurant, cafe and performance', async t => {
  const {generateFallbackPicks, fallbackRequestBody} = await import('../functions/daily-recommendation/fallback.ts');
  const restaurant = 'https://example.com/restaurant';
  const cafe = 'https://example.com/cafe';
  const performance = 'https://tickets.example.com/events/winter-concert';
  let body;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (String(url).startsWith('https://www.pokitstory.com/')) {
      return Response.json({items: [{itemId: 7, title: '지난 추천', author: 'A'}, {itemId: 8, title: '겨울 책', author: 'B'}]});
    }
    body = JSON.parse(init.body);
    return Response.json({status: 'completed', output: [
      {type: 'web_search_call', action: {sources: [{url: restaurant}, {url: cafe}, {url: performance}]}},
      {type: 'message', content: [{type: 'output_text', text: JSON.stringify({
        prompt: {name: '창밖 풍경 찍기', reason: '오늘 하늘을 남겨 보세요.'},
        season: {name: '군고구마 먹기', reason: '따뜻한 간식이 좋아요.'},
        book: {index: 0, reason: '긴 밤에 읽기 좋아요.'},
        restaurant: {name: '성수 국밥', reason: '국물이 진해요.', url: restaurant, venueArea: '성동구 성수동'},
        cafe: {name: '성수 커피', reason: '창가가 좋아요.', url: cafe, venueArea: '성동구 성수동'},
        place: {name: '서울숲', reason: '산책하기 좋아요.', url: performance, venueArea: '성동구 성수동'},
      })}]},
    ]});
  });
  const picks = await generateFallbackPicks('2026-11-30', '서울특별시 성동구 성수동', ['지난 추천'], 'test', 'user:2026-11-30');
  assert.deepEqual(picks.map(p => p.category), ['daily_prompt', 'season_idea', 'restaurant', 'cafe', 'nearby_place', 'fallback_v2']);
  assert.deepEqual(JSON.parse(body.input).books, []);
  assert.equal(body.max_tool_calls, 3);
  assert.equal(fallbackRequestBody('2026-11-30', '', [], []).max_tool_calls, 3);
  assert.doesNotMatch(body.instructions, /osulloc|오설록|팩피|옥스라이브/i);
});

test('no personal data: drop unsourced or out-of-area places, and keep a repeated idea when it is the only one', async () => {
  const {readFallback, isCurrentFallback, combineDailyPicks, hasPlacePass} = await import('../functions/daily-recommendation/fallback.ts');
  const empty = {name: '', reason: '', url: '', venueArea: ''};
  const read = (restaurant, sources, recent = [], area = '서울 성동구', place = empty) => readFallback({status: 'completed', output: [
    {type: 'web_search_call', action: {sources: sources.map(url => ({url}))}},
    {type: 'message', content: [{type: 'output_text', text: JSON.stringify({
      prompt: {name: '창밖 풍경 찍기', reason: '오늘 하늘을 남겨 보세요.'},
      season: {name: '', reason: ''},
      book: {index: -1, reason: ''},
      restaurant: {name: '공원', reason: '걸어 보세요.', venueArea: '성동구', ...restaurant},
      cafe: empty,
      place,
    })}]},
  ]}, area, recent, []).map(p => p.category);
  const url = 'https://example.com/park';
  const show = 'https://tickets.example.com/events/winter-concert';
  assert.deepEqual(read({url}, [url]), ['daily_prompt', 'restaurant']);
  assert.deepEqual(read({url}, []), ['daily_prompt']);
  assert.deepEqual(read({url, venueArea: '강남구'}, [url]), ['daily_prompt']);
  assert.deepEqual(read({url: 'https://search.naver.com/search.naver?q=x'}, ['https://search.naver.com/search.naver?q=x']), ['daily_prompt']);
  assert.deepEqual(read({url}, [url], ['창밖 풍경 찍기', '공원']), ['daily_prompt', 'restaurant']);
  assert.deepEqual(read({url, venueArea: '서울'}, [url], [], ''), ['daily_prompt', 'restaurant']);
  assert.deepEqual(read({url: show}, [show]), ['daily_prompt']);
  assert.deepEqual(read(empty, [show], [], '서울 성동구', {name: '서울숲', reason: '산책하기 좋아요.', url: show, venueArea: '성동구'}), ['daily_prompt', 'nearby_place']);
  assert.equal(isCurrentFallback([{category: 'daily_prompt', name: '글감'}]), false);
  assert.equal(isCurrentFallback([{category: 'daily_prompt'}, {category: 'fallback_v2'}]), true);
  assert.equal(isCurrentFallback([{category: 'birthday', name: '차'}]), true);
  const personal = [{category: 'birthday', name: '케이크'}];
  const fallback = [
    {category: 'daily_prompt', name: '글'},
    {category: 'restaurant', name: '국밥'},
    {category: 'cafe', name: '커피'},
    {category: 'nearby_place', name: '서울숲'},
    {category: 'fallback_v2', name: ''},
  ];
  assert.deepEqual(combineDailyPicks(personal, fallback, true).map(p => p.category), ['birthday', 'daily_prompt', 'restaurant', 'cafe', 'nearby_place', 'outing_v1', 'pair_v1', 'record_v1']);
  assert.deepEqual(combineDailyPicks([], fallback, true).map(p => p.category), ['daily_prompt', 'restaurant', 'cafe', 'nearby_place', 'fallback_v2', 'outing_v1', 'pair_v1', 'record_v1']);
  assert.equal(hasPlacePass(personal), false);
  assert.equal(hasPlacePass(combineDailyPicks(personal, [], false)), true);
  assert.deepEqual(
    combineDailyPicks(
      [{category: 'next_book', name: '이어서'}],
      [...fallback, {category: 'season_book', name: '계절 책'}],
      false,
    ).map(p => p.category),
    ['next_book', 'daily_prompt', 'restaurant', 'cafe', 'nearby_place', 'pair_v1', 'record_v1'],
  );
});

test('general book candidates: eight charts merged, shuffled per user and day, recent skipped', async t => {
  const {chartBooks} = await import('../functions/daily-recommendation/books.ts');
  const feeds = [];
  t.mock.method(globalThis, 'fetch', async url => {
    const feed = new URL(String(url)).searchParams.get('query');
    feeds.push(feed);
    return Response.json({items: Array.from({length: 20}, (_, i) => ({itemId: feeds.length * 100 + i, title: `${feed} ${i}`, author: 'A'}))});
  });
  const a = await chartBooks(['bestsellerSteady 0'], 'u1:2026-11-30');
  assert.deepEqual(feeds.sort(), ['bestseller', 'bestsellerDaily', 'bestsellerDeal', 'bestsellerMonthly', 'bestsellerRealtime', 'bestsellerSteady', 'newproduct', 'newproductAttention']);
  assert.equal(a.length, 8);
  assert.ok(!a.some(b => b.title === 'bestsellerSteady 0'));
  const titles = async seed => (await chartBooks([], seed)).map(b => b.title).join();
  assert.equal(await titles('u1:2026-11-30'), await titles('u1:2026-11-30'));
  assert.notEqual(await titles('u1:2026-11-30'), await titles('u1:2026-12-01'));
  assert.notEqual(await titles('u1:2026-11-30'), await titles('u2:2026-11-30'));
  const everyTitle = ['bestseller', 'bestsellerDaily', 'bestsellerDeal', 'bestsellerMonthly', 'bestsellerRealtime', 'bestsellerSteady', 'newproduct', 'newproductAttention']
    .flatMap(feed => Array.from({ length: 20 }, (_, i) => `${feed} ${i}`));
  const onlyRecent = await chartBooks(everyTitle, 'u1:2026-11-30');
  assert.equal(onlyRecent.length, 8);
});

test('Apple Books field charts keep source positions and match only the exact storefront edition', async t => {
  const { chartBooks } = await import('../functions/daily-recommendation/books.ts');
  const { loadAppleBookCharts, appleBookChartPosition } = await import('../functions/daily-recommendation/appleBookCharts.ts');
  t.mock.method(globalThis, 'fetch', async url => {
    const storefront = new URL(url).pathname.split('/')[1];
    const link = `https://books.apple.com/${storefront}/book/id123456`;
    const entry = url.includes('/topfreeebooks/') && url.includes('genre=9002') ? [
      { id: { label: link } },
      { id: { label: 'https://books.apple.com/gb/book/id000000' }, 'im:name': { label: 'Wrong storefront' } },
      { id: { label: link }, 'im:name': { label: 'Ranked book' } },
    ] : [];
    return Response.json({ feed: { id: { label: url }, entry } });
  });
  for (const [locale, storefront, field] of [
    ['en', 'us', 'Nonfiction'], ['ja', 'jp', 'ノンフィクション'], ['zh-TW', 'tw', '非小說'],
  ]) {
    const appleBooks = loadAppleBookCharts(locale);
    const [book] = await chartBooks([], 'seed', 1, locale, { appleBooks });
    const position = { field, rank: 3, appleChart: 'free' };
    assert.deepEqual(book.bookChartPosition, position);
    assert.deepEqual(appleBookChartPosition(await appleBooks, `https://books.apple.com/${storefront}/book/renamed/id123456?uo=4`), position);
    assert.equal(appleBookChartPosition(await appleBooks, 'https://books.apple.com/gb/book/id123456'), undefined);
  }
});

test('overseas reading recommendations use Apple Books for searches and chart fallback', async t => {
  const {bookChoices, chartBooks} = await import('../functions/daily-recommendation/books.ts');
  const requests = [];
  t.mock.method(globalThis, 'fetch', async input => {
    const url = new URL(input);
    requests.push(url);
    const locale = url.searchParams.get('locale');
    const store = {en: 'us', ja: 'jp', 'zh-TW': 'tw'}[locale];
    if (!url.searchParams.has('operation')) return Response.json({items: []});
    return Response.json({items: [
      {itemId: 1, title: 'Apple title', link: 'https://books.apple.com/' + store + '/book/id1'},
      {itemId: 2, title: 'Wrong provider', link: 'https://www.yes24.com/product/goods/2'},
      ...(locale === 'zh-TW' ? [{itemId: 3, title: 'Wrong storefront', link: 'https://books.apple.com/us/book/id3'}] : []),
    ]});
  });
  for (const locale of ['en', 'ja', 'zh-TW']) {
    const books = await chartBooks([], 'seed', 8, locale);
    assert.deepEqual(books.map(book => book.title), ['Apple title']);
  }
  const shelf = {finishedId: 'a', completedAt: 1, books: [
    {id: 'a', title: 'Finished title', author: 'Author', status: 'done'},
    {id: 'b', title: 'Wishlist title', author: 'Author', status: 'want'},
  ]};
  const next = await bookChoices(shelf, [], 'ja');
  assert.equal(next.source, 'search');
  assert.equal(next.candidates[0].url, 'https://books.apple.com/jp/book/id1');
  assert.ok(requests.some(url => url.hostname === 'itunes.apple.com' && url.pathname.includes('/rss/')));
  assert.ok(requests.filter(url => !url.pathname.includes('/rss/')).every(url => url.pathname === '/api/library-books'));
  assert.ok(requests.some(url => url.searchParams.get('query') === 'Author'));
  const taiwan = await bookChoices(shelf, [], 'zh-TW');
  assert.equal(taiwan.candidates[0].url, 'https://books.apple.com/tw/book/id1');
  assert.ok(requests.some(url => url.hostname === 'itunes.apple.com' && url.searchParams.get('country') === 'TW'));
});

test('no hardcoded picks: request carries no catalog and unsourced brand pages are rejected', () => {
  const body = requestBody(events, events[0].date, []);
  assert.equal('catalog' in JSON.parse(body.input), false);
  assert.doesNotMatch(body.instructions, /osulloc|오설록|팩피|옥스라이브/i);
  assert.equal(parse('birthday', 'https://www.osulloc.com/kr/ko/shop/item/teashop/16968'), null);
});

test('reason copy drops markdown and bare citation links', async () => {
  const {cleanCopy, validateEventPick} = await import('../functions/daily-recommendation/recommend.ts');
  assert.equal(
    cleanCopy('창가가 밝아요. ([aubrey-house.com](https://aubrey-house.com/Ko/pages/shibuya-jinnan?utm_source=openai))'),
    '창가가 밝아요.',
  );
  assert.equal(cleanCopy('자리 여유가 있어요 https://example.com/cafe'), '자리 여유가 있어요');
  const pick = {
    eventIndex: 0,
    category: 'friend_meal',
    name: '오드리 하우스',
    reason: '조용한 시간에 들러 보기 좋아요. ([aubrey-house.com](https://aubrey-house.com/Ko/pages/shibuya-jinnan?utm_source=openai))',
    url: link,
    venueArea: '성수',
  };
  const sourced = [{type: 'web_search_call', action: {sources: [{url: link}]}}];
  assert.equal(validateEventPick(pick, sourced, events, [], []).reason, '조용한 시간에 들러 보기 좋아요.');
});

test('a sourced pick is kept when its name repeats a recent recommendation', async () => {
  const {validateEventPick} = await import('../functions/daily-recommendation/recommend.ts');
  const pick = {eventIndex: 0, category: 'friend_meal', name: '예시', reason: '두 분이 코스를 즐겨 보세요.', url: link, venueArea: '성수'};
  const sourced = [{type: 'web_search_call', action: {sources: [{url: link}]}}];
  assert.equal(validateEventPick(pick, sourced, events, ['예시'], []).name, '예시');
});

test('recent repeats are caught even when reworded, and themes vary per user and day', async () => {
  const {seenRecently} = await import('../functions/daily-recommendation/recommend.ts');
  const {dailyThemes} = await import('../functions/daily-recommendation/fallback.ts');
  assert.ok(seenRecently('은행잎 산책길', ['은행잎 산책']));
  assert.ok(seenRecently('서울숲', ['서울 숲']));
  assert.equal(seenRecently('차', ['녹차 라떼']), false);
  assert.equal(seenRecently('군고구마 먹기', ['은행잎 산책']), false);
  assert.deepEqual(dailyThemes('u1:2026-11-30'), dailyThemes('u1:2026-11-30'));
  const days = new Set(Array.from({length: 10}, (_, i) => JSON.stringify(dailyThemes(`u1:2026-12-${10 + i}`))));
  assert.ok(days.size >= 8);
});

test('each event in the week carries days left so the pick fits the lead time', () => {
  const day = '2026-12-02';
  const week = eventsInWeek([
    { date: '2026-11-30', title: '저녁 약속' },
    { date: '2026-12-02', title: '기념일', important: true },
    { date: '2026-12-06', title: '엄마 생신' },
  ], day);
  assert.deepEqual(week.map(e => e.daysLeft), [-2, 0, 4]);
  const body = requestBody(week, day, []);
  assert.deepEqual(JSON.parse(body.input).events.map(e => e.daysLeft), [-2, 0, 4]);
  assert.match(body.instructions, /daysLeft/);
});


test('plan preparation preserves advice and only returns a usable generic search phrase', async t => {
  const name = '주문 확인';
  const reason = '픽업 시간을 확인하세요';
  const titles = ['케이크 픽업', '가족 식사', '파티 준비'];
  const queries = ['케이크  보관 방법', '가족 식사', '주문번호 12345'];
  t.mock.method(globalThis, 'fetch', async (_url, request) => {
    const body = JSON.parse(request.body);
    assert.equal(body.tools, undefined);
    return Response.json({ status: 'completed', output: [{
      type: 'message', content: [{ type: 'output_text', text: JSON.stringify({
        plans: queries.map((searchQuery, index) => ({ index, name, reason, searchQuery })),
      }) }],
    }] });
  });
  const plans = await preparePlans(titles.map(title => ({ title, date: '2026-12-03', time: '' })), 'ko', 'test', '2026-12-03');
  assert.deepEqual(plans.map(plan => plan.searchQuery), ['케이크 보관 방법', null, null]);
  assert.ok(plans.every(plan => plan.name === name && plan.reason === reason));
});

test('plan refresh sources a birthday gift and meal in the same request as preparation text', async t => {
  const day = '2026-12-04';
  const events = ['케이크 픽업', '어머니 생신'].map(title => ({ date: day, title, time: '' }));
  const gift = { eventIndex: 1, category: 'birthday', name: '찻잔', reason: '선물', url: 'https://gift.kakao.com/product/123' };
  const meal = { eventIndex: 1, category: 'anniversary', name: '식당', reason: '식사', venueArea: '서울 성수', url: link };
  const provider = t.mock.method(globalThis, 'fetch', async (_, request) => {
    const body = JSON.parse(request.body);
    assert.equal(body.tools[0].type, 'web_search');
    assert.equal(JSON.parse(body.input).events[1].nearbyArea, '성수');
    return Response.json({ status: 'completed', output: [
      { type: 'web_search_call', action: { sources: [{ url: gift.url }, { url: meal.url }] } },
      { type: 'message', content: [{ type: 'output_text', text: JSON.stringify({
        plans: events.map((_, index) => ({ index, name: '준비', reason: '미리 준비', searchQuery: null })),
        links: [gift, meal, { ...gift, url: 'https://gift.kakao.com/product/999' }],
      }) }] },
    ] });
  });
  const result = await preparePlans(events, 'ko', 'test', day, '성수');
  assert.equal(provider.mock.callCount(), 1);
  assert.deepEqual(result[0].links, []);
  assert.deepEqual(result[1].links.map(pick => pick.url), [gift.url, 'https://m.search.naver.com/search.naver?query=' + encodeURIComponent(meal.name)]);
});

test('neighborhood refresh skips previous venues and tops up with sourced local cafes and restaurants', async t => {
  const {generateNeighborhoodFood} = await import('../functions/daily-recommendation/fallback.ts');
  const area = '서울 성동구';
  const venue = (name, category, n) => ({ name, category, url:'https://example.com/venue/'+n, reason:'특색 있는 메뉴', venueArea:area, bookingUrl:'' });
  const old = venue('이전 식당', 'restaurant', 1);
  const first = venue('새 식당', 'restaurant', 2);
  const second = venue('새 카페', 'cafe', 3);
  const third = venue('또 다른 식당', 'restaurant', 4);
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (_, init) => {
    const exclude = JSON.parse(JSON.parse(init.body).input).exclude;
    assert.ok(exclude.includes(old.name));
    if (calls) assert.ok(exclude.includes(first.name));
    const venues = calls++ ? [second,third] : [old,first,first,{...second,venueArea:'부산'}];
    return Response.json({status:'completed',output:[
      {type:'web_search_call',action:{sources:venues.map(({url})=>({url}))}},
      {type:'message',content:[{type:'output_text',text:JSON.stringify({venues})}]},
    ]});
  });
  const picks = await generateNeighborhoodFood(area,'ko',[old],'test');
  assert.deepEqual(picks.map(p => p.name),[first.name,second.name,third.name]);
  assert.equal(calls,2);
});

test('work venues are an additional intent; dates, celebrations and ordinary cafe outings keep their original schema', async () => {
  const { isWorkPlaceCandidate } = await import('../functions/daily-recommendation/workPlaceIntent.ts');
  for (const title of ['이태원 작업', '카페에서 공부', '홍대 일', '일하기', '성수에서 일', '면접 준비 미리미리', '이력서 쓰기', '자소서 수정', '기획서 작성', '시험 대비', '포트폴리오 만들기', '코딩', '독서', '과제 하기', '글쓰기']) {
    assert.ok(isWorkPlaceCandidate(title), title);
  }
  for (const title of ['생일', '내일', '12월 9일', '성수 카페', '카페 데이트', '기념일 식사', '공부 끝나고 데이트', '면접 참석', '집에서 이력서 쓰기', '이력서 제출', '면접 준비물 확인']) {
    const body = requestBody([{ date: '2026-12-09', title }], '2026-12-09', []);
    assert.ok(!body.text.format.schema.properties.category.enum.includes('work_place'), title);
  }
});

test('work place requires a sourced venue and fit, in the destination or the consenting neighborhood', async () => {
  const { validateEventPick } = await import('../functions/daily-recommendation/recommend.ts');
  const url = 'https://place.map.kakao.com/12345';
  const evidenceUrl = 'https://example.com/study-space';
  const pick = { category: 'work_place', eventIndex: 0, name: '예시 공간', reason: '개인 열람석이 있어요.', url, evidenceUrl };
  const checked = (title, nearbyArea, titleArea, venueArea, evidence = evidenceUrl) => validateEventPick(
    { ...pick, titleArea, venueArea }, [{ type: 'web_search_call', action: { sources: [{ url }, { url: evidence }] } }],
    [{ date: '2026-12-09', title, nearbyArea }], [], [],
  );
  assert.ok(checked('이태원 작업', '성수', '이태원', '서울 이태원동'));
  assert.ok(checked('이태원 작업', '', '이태원', '서울 이태원동'));
  assert.equal(checked('이태원 작업', '성수', '이태원', '서울 성수동'), null);
  assert.ok(checked('공부', '서울 성수', '', '서울 성동구 성수동'));
  assert.equal(checked('공부', '', '', '서울 성수동'), null);
  assert.equal(checked('공부', '성수', '', '서울 성수동', ''), null);
  assert.equal(checked('성수 카페 데이트', '', '성수', '서울 성수동'), null);
});

test('one plan request returns a verified work venue with advice for each destination, suppressing generic searches', async t => {
  const day = '2026-12-10';
  const events = ['성수에서 작업', '부산 서면에서 공부', 'Work in Soho', '집에서 작업'].map(title => ({ title, date: day, time: '' }));
  const areas = ['성수', '서면', 'Soho', null];
  const venues = ['https://m.place.naver.com/restaurant/123/home', 'https://www.diningcode.com/profile.php?rid=abc123', 'https://www.yelp.com/biz/test-soho'];
  const source = 'https://example.org/work-seats';
  const provider = t.mock.method(globalThis, 'fetch', async (_, request) => {
    assert.equal(JSON.parse(request.body).tools[0].type, 'web_search');
    const links = venues.map((url, eventIndex) => ({ eventIndex, category: 'work_place', titleArea: areas[eventIndex],
      venueArea: areas[eventIndex], name: 'Work space ' + eventIndex, reason: '개인 좌석이 있어요.', url, evidenceUrl: source }));
    links.push({ ...links[0], url: 'https://www.diningcode.com/list.php?query=laptop' });
    return Response.json({ status: 'completed', output: [
      { type: 'web_search_call', action: { sources: [...links.map(p => p.url), source].map(url => ({ url })) } },
      { type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ links, plans: areas.map((area, index) => ({
        index, name: '이용 시간 확인', reason: '도착 전에 확인하세요.', searchQuery: '노트북 작업 집중력 높이는 방법', workPlaceArea: area,
      })) }) }] },
    ] });
  });
  const plans = await preparePlans(events, 'ko', 'test', day);
  assert.equal(provider.mock.callCount(), 1);
  assert.deepEqual(plans.map(plan => plan.links[0]?.url), [
    'https://m.search.naver.com/search.naver?query=Work%20space%200',
    'https://m.search.naver.com/search.naver?query=Work%20space%201',
    'https://www.google.com/search?q=Work%20space%202', undefined,
  ]);
  assert.ok(plans.every(plan => plan.searchQuery === null && plan.name === '이용 시간 확인' && !plan.workPlaceUnavailable));
});

test('uses the same response for a directory fallback and reports unverified locations without an advice link', async t => {
  const day = '2026-12-10';
  const events = ['연남 카페에서 작업', '판교에서 작업'].map(title => ({ title, date: day, time: '' }));
  let aiCalls = 0;
  t.mock.method(globalThis, 'fetch', async (url, request) => {
    if (url === 'https://places.googleapis.com/v1/places:searchText') {
      const query = JSON.parse(request.body).textQuery;
      assert.doesNotMatch(query, /강남|에서 작업/);
      return Response.json({ places: [{
        displayName: { text: '테스트 스터디카페' }, formattedAddress: '서울 마포구 연남동',
        googleMapsUri: 'https://maps.google.com/?cid=123456', businessStatus: 'OPERATIONAL',
        types: ['cafe'], primaryTypeDisplayName: { text: '카페' },
      }] });
    }
    aiCalls++;
    return Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({
      plans: ['연남', '판교'].map((workPlaceArea, index) => ({ index, workPlaceArea, name: '자리 확인', reason: '방문 전에 확인해요.', searchQuery: '집중력 높이는 법' })),
      links: [],
    }) }] }] });
  });
  const [found, missing] = await preparePlans(events, 'ko', 'test', day, '강남', undefined, 'directory-key');
  assert.equal(aiCalls, 1);
  assert.equal(found.links[0].name, '테스트 스터디카페');
  assert.equal(found.searchQuery, null);
  assert.equal(missing.workPlaceUnavailable, true);
  assert.deepEqual(missing.links, []);
  assert.equal(missing.searchQuery, null);
});
