import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readResult,
  requestBody,
  resolveTargetDay,
  upcoming,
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
test('local dates: today through seven days ahead', () => {
  const input = ['2026-11-28', '2026-11-29', '2026-12-06', '2026-12-07'].map(
    (date) => ({ ...events[0], date }),
  );
  assert.deepEqual(upcoming(input, events[0].date).map((e) => e.date), [
    '2026-11-29',
    '2026-12-06',
  ]);
  assert.throws(() =>
    upcoming([{ title: '생일', date: '2026-11-31' }], events[0].date)
  );
});
test('a single sourced detail for each supported event', () => {
  for (const category of ['anniversary', 'friend_meal']) {
    assert.equal(parse(category, link).url, link);
  }
  assert.ok(
    parse('birthday', 'https://smartstore.naver.com/teashop/products/16968'),
  );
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
  assert.equal(parse('none', ''), null);
});
test('one search budget and bounded input history sent as data', () => {
  const body = requestBody(events, events[0].date, ['지난 식당']);
  assert.equal(body.max_tool_calls, 1);
  assert.deepEqual(JSON.parse(body.input).recent, ['지난 식당']);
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
    upcoming([{ ...events[0], preferences }], events[0].date);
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

test('one request returns both important events plus one hobby, ignoring model duplicates', async t=>{
  const {generateDailyBatch,recentDiary}=await import('../functions/daily-recommendation/batch.ts');
  const day='2026-11-29';
  const events=[{date:day,title:'생신',important:true},{date:day,title:'기념일',important:true},{date:day,title:'친구 만남'}];
  const gift={eventIndex:0,category:'birthday',name:'배 향 티백',reason:'배 향이 나요.',url:'https://smartstore.naver.com/teashop/products/16968'};
  const dinner={eventIndex:1,category:'anniversary',name:'예시 비스트로',reason:'성수에서 만나요.',url:'https://app.catchtable.co.kr/ct/shop/example_bistro'};
  const friend={...dinner,category:'friend_meal',eventIndex:2};
  let calls=0;
  t.mock.method(globalThis,'fetch',async()=>{
    calls++;
    return Response.json({status:'completed',output:[{type:'web_search_call',action:{sources:[{url:gift.url},{url:dinner.url}]}},{type:'message',content:[{type:'output_text',text:JSON.stringify({
      events:[gift,gift,dinner,friend],leisure:{kind:'diary',index:0,name:'공원 산책',reason:'주말에 걸어 보세요.'}
    })}]}]});
  });
  const diaries=recentDiary([{date:day,text:'공원에 가고 싶다'},{date:'2026-10-01',text:'오래된 메모'}],day);
  assert.equal(diaries.length,1);
  const result=await generateDailyBatch(events,day,[],undefined,diaries,'test');
  assert.equal(calls,1);
  assert.deepEqual(result.map(r=>r.category),['birthday','anniversary','diary']);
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
        performance: {name: '겨울 공연', reason: '이번 주에 해요.', url: performance, venueArea: '성동구 성수동'},
      })}]},
    ]});
  });
  const picks = await generateFallbackPicks('2026-11-30', '서울특별시 성동구 성수동', ['지난 추천'], 'test', 'user:2026-11-30');
  assert.deepEqual(picks.map(p => p.category), ['daily_prompt', 'season_idea', 'season_book', 'restaurant', 'cafe', 'performance', 'fallback_v2']);
  assert.equal(picks[2].name, '겨울 책');
  assert.equal(picks[2].url, 'https://www.yes24.com/product/goods/8');
  assert.equal(body.max_tool_calls, 3);
  assert.equal(fallbackRequestBody('2026-11-30', '', [], []).max_tool_calls, 3);
  assert.doesNotMatch(body.instructions, /osulloc|오설록|팩피|옥스라이브/i);
});

test('no personal data: drop unsourced or out-of-area places, and keep a repeated idea when it is the only one', async () => {
  const {readFallback, isCurrentFallback} = await import('../functions/daily-recommendation/fallback.ts');
  const empty = {name: '', reason: '', url: '', venueArea: ''};
  const read = (restaurant, sources, recent = [], area = '서울 성동구', performance = empty) => readFallback({status: 'completed', output: [
    {type: 'web_search_call', action: {sources: sources.map(url => ({url}))}},
    {type: 'message', content: [{type: 'output_text', text: JSON.stringify({
      prompt: {name: '창밖 풍경 찍기', reason: '오늘 하늘을 남겨 보세요.'},
      season: {name: '', reason: ''},
      book: {index: -1, reason: ''},
      restaurant: {name: '공원', reason: '걸어 보세요.', venueArea: '성동구', ...restaurant},
      cafe: empty,
      performance,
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
  assert.deepEqual(read(empty, [show], [], '서울 성동구', {name: '겨울 공연', reason: '이번 주에 해요.', url: show, venueArea: '성동구'}), ['daily_prompt', 'performance']);
  assert.equal(isCurrentFallback([{category: 'daily_prompt', name: '글감'}]), false);
  assert.equal(isCurrentFallback([{category: 'daily_prompt'}, {category: 'fallback_v2'}]), true);
  assert.equal(isCurrentFallback([{category: 'birthday', name: '차'}]), true);
});

test('general book candidates: five charts merged, shuffled per user and day, recent skipped', async t => {
  const {chartBooks} = await import('../functions/daily-recommendation/books.ts');
  const feeds = [];
  t.mock.method(globalThis, 'fetch', async url => {
    const feed = new URL(String(url)).searchParams.get('query');
    feeds.push(feed);
    return Response.json({items: Array.from({length: 20}, (_, i) => ({itemId: feeds.length * 100 + i, title: `${feed} ${i}`, author: 'A'}))});
  });
  const a = await chartBooks(['bestsellerSteady 0'], 'u1:2026-11-30');
  assert.deepEqual(feeds.sort(), ['bestseller', 'bestsellerMonthly', 'bestsellerRealtime', 'bestsellerSteady', 'newproductAttention']);
  assert.equal(a.length, 8);
  assert.ok(!a.some(b => b.title === 'bestsellerSteady 0'));
  const titles = async seed => (await chartBooks([], seed)).map(b => b.title).join();
  assert.equal(await titles('u1:2026-11-30'), await titles('u1:2026-11-30'));
  assert.notEqual(await titles('u1:2026-11-30'), await titles('u1:2026-12-01'));
  assert.notEqual(await titles('u1:2026-11-30'), await titles('u2:2026-11-30'));
  const everyTitle = ['bestseller', 'bestsellerMonthly', 'bestsellerRealtime', 'bestsellerSteady', 'newproductAttention']
    .flatMap(feed => Array.from({ length: 20 }, (_, i) => `${feed} ${i}`));
  const onlyRecent = await chartBooks(everyTitle, 'u1:2026-11-30');
  assert.equal(onlyRecent.length, 8);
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
  assert.ok(requests.every(url => url.pathname === '/api/library-books'));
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
  const day = '2026-11-30';
  const week = upcoming([
    { date: '2026-11-30', title: '저녁 약속' },
    { date: '2026-12-02', title: '기념일', important: true },
    { date: '2026-12-07', title: '엄마 생신' },
  ], day);
  assert.deepEqual(week.map(e => e.daysLeft), [0, 2, 7]);
  const body = requestBody(week, day, []);
  assert.deepEqual(JSON.parse(body.input).events.map(e => e.daysLeft), [0, 2, 7]);
  assert.match(body.instructions, /daysLeft/);
});
