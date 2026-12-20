import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { preparePlanCards } from '../functions/daily-recommendation/planCards.ts';
import { hikingDaylight } from '../functions/daily-recommendation/hikingDaylight.ts';
import { planFields } from '../functions/daily-recommendation/planCardTypes.ts';

const date = '2026-12-12';
const preparation = '작업할 문서를 미리 내려받아 오프라인에서도 열리는지 확인하세요.';
const advice = { field: 'next_step', name: preparation, detail: '', url: null };
const areaAdvice = { ...advice, detail: '작업 장소를 추천받으려면 위치 사용을 허용하거나 일정에 동네나 역 이름을 적어 주세요.' };
const today = '2026-12-10';
const naver = name => 'https://m.search.naver.com/search.naver?query=' + encodeURIComponent(name);
const google = name => 'https://www.google.com/search?q=' + encodeURIComponent(name);
const cafe = 'https://place.map.kakao.com/32819';
const restaurant = 'https://www.diningcode.com/profile.php?rid=R801';
const trail = 'https://park.example.org/trails/412';
const almanac = 'https://astro.example.org/solar?year=2026&month=12';
const item = (field, name, url, venueArea, overrides = {}) => ({
  field, name, url, venueArea, sourceUrl: url, status: 'verified', authority: 'official', forDate: date, detail: '', ...overrides,
});
const step = (action, destination, items = [], fieldOrder = []) => ({
  workspaceNeed: action === 'work' ? 'solo' : action === 'meeting' ? 'group' : 'none',
  action, destination, items, fieldOrder,
});
const solo = (...args) => ({ ...step(...args), workspaceNeed:'solo' });

// Fixtures describe the semantic output. Exercise source validation and card assembly without a live model.
async function prepare(t, event, actions, sources = [], question = '', nearbyArea = '', mapFeatures, retry) {
  const provider = t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (mapFeatures && new URL(url).hostname === 'photon.komoot.io') return Response.json({features: mapFeatures(new URL(url).searchParams)});
    if (String(url).includes('.wikipedia.org/')) return Response.json({query:{pages:[]}});
    assert.equal(url, 'https://api.openai.com/v1/responses');
    const request = JSON.parse(init.body);
    const input = JSON.parse(request.input);
    if (request.text.format.name === 'local_venue_retry') {
      if (!retry) return new Response(null,{status:503});
      return Response.json({status:'completed',output:[
        {type:'web_search_call', action:{sources:retry.sources.map(url => ({url}))}},
        {type:'message',content:[{type:'output_text',text:JSON.stringify(retry.result)}]},
      ]});
    }
    assert.equal(input.events.length, 1);
    if (event.savedUrl) assert.equal(request.input.includes(event.savedUrl), false);
    return Response.json({status: 'completed', output: [
      {type: 'web_search_call', action: {sources: sources.map(url => ({url}))}},
      {type: 'message', content: [{type: 'output_text', text: JSON.stringify({cards: [{index: 0, preparation, actions, question, questionKind: question ? 'ambiguous_name' : 'none', questionSubject: question ? event.title : ''}]})}]},
    ]});
  });
  const [card] = await preparePlanCards([{date, time: '', ...event}], 'ko', 'test-key', today, nearbyArea);
  const calls = provider.mock.calls.filter(call => call.arguments[0] === 'https://api.openai.com/v1/responses');
  const formats = calls.map(call => JSON.parse(call.arguments[1].body).text.format.name);
  assert.deepEqual(formats, (retry || card.workspaceFallback || card.mealFallback)
    ? ['calendar_plan_cards','local_venue_retry'] : ['calendar_plan_cards']);
  return card;
}

test('combines workspace, advice and dinner in order, carrying forward the destination', async t => {
  const card = await prepare(t, {title: '신촌 출발, 망원에서 원고 편집을 마치고 저녁'}, [
    step('work', '망원', [item('workspace', '작업 카페', cafe, '서울 망원동', {detail: '콘센트 좌석 이용'}),
      item('next_step', '안쪽 작업석을 이용하세요.', '', '', {status: 'advice'})]),
    step('meal', '', [item('meal', '저녁 식당', restaurant, '망원동')]),
  ], [cafe, restaurant], '', '대전 서구');
  assert.deepEqual(card.items.map(x => [x.field, x.url]), [['workspace',naver('작업 카페')],['next_step',null],['meal',naver('저녁 식당')]]);
});

test('keeps destination-specific stops and rejects generic content, unsourced URLs and origin-area venues', async t => {
  const article = 'https://magazine.example.com/work-better';
  const card = await prepare(t, {title: '전주에서 회의하고 부산으로 이동해서 저녁'}, [
    step('meeting', '전주', [item('meeting_place', '회의 팁', article, '전주'), item('meal', '전주 한식', restaurant, '전주')]),
    step('meal', '부산', [item('meal', '전주 한식', restaurant, '전주'), item('meal', '부산 식당', cafe, '부산')]),
  ], [restaurant, article], '', '서울');
  assert.deepEqual(card.items.map(x => [x.field, !!x.missing, x.url]), [['meal',false,naver('전주 한식')],['next_step',false,null]]);
});

test('combines movie, showtime and meal, preserves a known film and rejects the wrong date', async t => {
  const card = await prepare(t, {title: '광주에서 달빛 영화 데이트'}, [
    { ...step('cinema_date', '광주', [
      item('film', '달빛', '', '', {status:'given'}),
      item('screening', '17:00', trail, '광주', {forDate:'2026-12-11'}),
      item('meal','영화관 옆 식당',restaurant,'광주'),
    ]), diningEvidence: '데이트' },
  ], [restaurant, trail]);
  assert.deepEqual(card.items.map(x => [x.field, x.name, !!x.missing]), [['film','달빛',false], ['meal','영화관 옆 식당',false]]);
});

test('uses given meeting links privately and returns its agenda in that same card', async t => {
  const savedUrl = 'https://meet.example.com/invite/private';
  const card = await prepare(t, {title:'다음 등산 코스를 논의하는 온라인 회의', savedUrl}, [step('remote','',[
    item('connection','[saved link]','','',{status:'given'}),
    item('next_step','코스 후보를 함께 정하세요.','','',{status:'advice'}),
  ])]);
  assert.deepEqual(card.items.map(x => [x.field,x.url]), [['connection',savedUrl],['next_step',null]]);
});

test('separates the local trail, daily forecast and observation times, without an unsupported time in the route', async t => {
  const card = await prepare(t, {title:'설악산 대청봉 일출 산행'}, [
    step('hiking','설악산 대청봉',[
      item('route','대청봉 탐방로',trail,'속초 대청봉 탐방로',{detail:'탐방로를 따라가요. 일출은 07:30이에요.'}),
      item('sunrise','07:35',almanac,'속초',{detail:'속초 관측 지점 기준이에요.'}),
      item('sunset','17:14',almanac,'속초',{detail:'17:19'}),
      item('weather','비',trail,'설악산',{forDate:'2026-12-09'}),
    ], ['sunrise','route','weather','sunset']),
  ], [trail, 'https://astro.example.org/solar?month=12&year=2026']);
  assert.deepEqual(card.items.map(x => [x.field,x.name]), [['sunrise','07:35'],['route','대청봉 탐방로']]);
  assert.equal(card.items[1].detail, '탐방로를 따라가요.');
});

test('uses official edition-specific participation details and keeps ambiguity inside the card', async t => {
  const card = await prepare(t, {title:'항구 마라톤 대회 참가'}, [
    step('race_participation', '', [
      item('event_schedule','다른 해 일정',trail,'',{forDate:'2025-12-12'}),
      item('assembly','집결 장소 추측',trail,'',{authority:'directory'}),
    ]),
    step('clarify',''),
  ], [trail], '어느 지역의 대회인가요?');
  assert.deepEqual(card.items, [advice]);
  assert.equal(card.question,'');
});

test('all supported action fields are localized in each supported language', async () => {
  const {readFile} = await import('node:fs/promises');
  for (const locale of ['ko','en','ja','zh-TW']) {
    const messages = JSON.parse(await readFile(new URL('../../src/shared/lib/i18n/model/messages/' + locale + '.json', import.meta.url)));
    for (const field of [...Object.values(planFields).flat(), 'constraint', 'saved_link']) assert.ok(messages['assistant.planField.' + field], locale + ' ' + field);
  }
});

test('gets both local solar times for the requested day only after resolving a single named mountain', async t => {
  let ambiguous = false;
  const lookup = t.mock.method(globalThis, 'fetch', async url => {
    if (url.hostname === 'ko.wikipedia.org') return Response.json({query:{pages:[{
      title:'설악산', extract:'설악산은 대청봉이 있는 산이다.', coordinates:[{lat:38.12,lon:128.47,globe:'earth'}],
      pageprops: ambiguous ? {disambiguation:''} : {},
    }]}});
    assert.equal(url.hostname,'api.sunrisesunset.io');
    assert.equal(url.searchParams.get('lat'),'38.12');
    return Response.json({status:'OK',results:{date,sunrise:'07:28:07',sunset:'17:09:25',timezone:'Asia/Seoul'}});
  });
  const solar = await hikingDaylight('설악산 대청봉', date, 'ko');
  assert.deepEqual(solar.map(x => [x.field,x.name,x.source.name]), [['sunrise','07:28','SunriseSunset.io'],['sunset','17:09','SunriseSunset.io']]);
  assert.deepEqual(await hikingDaylight('설악산 대청봉', today, 'ko'), []);
  ambiguous = true;
  assert.deepEqual(await hikingDaylight('설악산 대청봉', date, 'ko'), []);
  assert.equal(lookup.mock.callCount(),5);
});

test('an unresolved workspace keeps independent preparation without venue-based advice or invented constraints', async t => {
  const card = await prepare(t, {title:'도서관 근처에서 일하기', location:'마포', time:'13:00'}, [
    step('work','',[
      item('workspace','일하기','','',{status:'given'}),
      item('next_step','집중력을 높여 보세요.','','',{status:'advice'}),
      item('constraint','정확한 출발 시각','','',{status:'missing',evidence:''}),
      item('meal','근처 식당',restaurant,'마포'),
    ]),
  ], [restaurant], '', '부산');
  assert.deepEqual(card.items, [advice]);
});

test('preserves each explicit verified or missing user constraint in the same card', async t => {
  const card = await prepare(t,{title:'서면에서 6인 미팅, 휠체어 접근 필요'},[step('meeting','서면',[
    item('constraint','6인 좌석',cafe,'서면',{evidence:'6인'}),
    item('constraint','접근성','','',{status:'missing',evidence:'휠체어 접근'}),
  ])],[cafe]);
  assert.deepEqual(card.items.filter(x => x.field === 'constraint').map(x => [x.name,!!x.missing]), [['6인 좌석',false]]);
});

test('resolves a geocoded Wikidata entity when the encyclopedia omits inline coordinates', async t => {
  const requests = [];
  t.mock.method(globalThis,'fetch', async url => {
    requests.push(url.hostname);
    if (url.hostname === 'en.wikipedia.org') return Response.json({query:{pages:[
      {title:'Example Peak', extract:'Example Peak is a mountain.', pageprops:{wikibase_item:'Q123'}},
    ]}});
    if (url.hostname === 'www.wikidata.org') {
      assert.equal(url.searchParams.get('entity'),'Q123');
      return Response.json({claims:{P625:[{rank:'normal',mainsnak:{datavalue:{value:{latitude:46,longitude:7,globe:'http://www.wikidata.org/entity/Q2'}}}}]}});
    }
    assert.equal(url.searchParams.get('lat'),'46');
    return Response.json({status:'OK',results:{date,sunrise:'08:01:11',sunset:'16:45:17',timezone:'Europe/Zurich'}});
  });
  assert.equal((await hikingDaylight('Example Peak',date,'en')).length,2);
  assert.deepEqual(requests,['en.wikipedia.org','www.wikidata.org','api.sunrisesunset.io']);
});

test('drops an inferred dinner and restaurant when only watching a movie is scheduled', async t => {
  const card = await prepare(t, { title: '영화보기' }, [
    { ...step('cinema_date', '', [item('film', '상영작', trail, ''), item('meal', '식당', restaurant, '서울')]), diningEvidence: '영화보기' },
    step('meal', '', [item('meal', '식당', restaurant, '서울')]),
  ], [trail, restaurant], '', '서울');
  assert.deepEqual(card.items.map(item => item.field), ['film']);
});

test('directory lookup can return an ordinary seated cafe for solo work without claiming unverified facilities', async t => {
  const { findPlanVenue } = await import('../functions/daily-recommendation/workPlaceDirectory.ts');
  const place = { id: 'ChIJCafe123', displayName: { text: '동네 커피' }, formattedAddress: '서울 광진구 화양동',
    primaryTypeDisplayName: { text: '카페' }, businessStatus: 'OPERATIONAL', types: ['cafe'] };
  t.mock.method(globalThis, 'fetch', async () => Response.json({ places: [
    { ...place, displayName: { text: '테이크아웃 카페' }, dineIn: false }, { ...place, dineIn: true },
  ] }));
  const result = await findPlanVenue('화양동', 'workspace', 'ko', 'test');
  assert.equal(result.name, '동네 커피');
  assert.equal(new URL(result.url).searchParams.get('query_place_id'), place.id);
  assert.equal(result.reason, '카페 · 서울 광진구 화양동');
});

test('accepts the verified operator’s own location page for an unlisted local workspace', async t => {
  const url = 'https://workspace.example.org/locations/central';
  const card = await prepare(t, { title: '발표 자료 작성' }, [
    step('work', '', [item('workspace', '동네 작업실', url, '서울 화양동', {detail: '공용 작업석'})]),
  ], [url], '', '서울 화양동');
  assert.deepEqual(card.items.map(x => [x.field,x.url]), [['workspace',naver('동네 작업실')],['meal',naver('서울 화양동 주변 식당 검색')],['next_step',null]]);
  assert.equal(card.mealFallback, true);
  assert.equal(card.workspaceFallback, undefined);
  assert.equal(card.items[0].source.url, url);
});

test('uses public map cafes in the resolved area and sends only place queries', async t => {
  const { mappedCafe } = await import('../functions/daily-recommendation/mappedCafe.ts');
  const region = { properties:{ name:'Central', city:'Example', district:'West', osm_key:'place', extent:[9.99,20.01,10.01,19.99] }, geometry:{ coordinates:[10,20] } };
  const cafe = { properties:{ name:'Local coffee', city:'Example', district:'West', street:'Market St', osm_type:'N', osm_id:123, osm_key:'amenity', osm_value:'cafe' }, geometry:{ coordinates:[10,20] } };
  const queries = [];
  t.mock.method(globalThis,'fetch',async raw => {
    const url = new URL(raw);
    queries.push(url.searchParams.get('q'));
    return Response.json({features: queries.length === 1 ? [region] : [
      { ...cafe, properties:{...cafe.properties, district:'East', name:'Other area'} }, cafe,
    ]});
  });
  const result = await mappedCafe('Example Central');
  assert.deepEqual(queries,['Example Central','cafe']);
  assert.equal(result.name,'Local coffee');
  assert.equal(result.url,'https://www.openstreetmap.org/node/123');
});

test('Korean work venue details open Naver Search by name and keep the operator link', async t => {
  const source = 'https://office.example.org/visit';
  const card = await prepare(t, {title:'자료 작성'}, [{...step('work','',[
    item('workspace','공용 작업실',source,'서울 광진구 화양동 11',{detail:'공용 작업석'}),
  ]), destinationCountry:'KR'}], [source], '', '서울 화양동');
  const url = new URL(card.items[0].url);
  assert.equal(url.origin + url.pathname, 'https://m.search.naver.com/search.naver');
  assert.equal(url.searchParams.get('query'), '공용 작업실');
  assert.equal(card.items[0].source.url,source);
});

for (const [country,area] of [['US','Seattle'],['TW','台北'],['JP','東京']]) {
  test('routes venue details by destination with a Korean UI: ' + country, async t => {
    const listing = 'https://www.yelp.com/biz/local-cafe';
    const tab = 'https://tabelog.com/tokyo/A1301/A130101/12345678/';
    const meal = country === 'JP' ? tab : listing;
    const card = await prepare(t,{ title:'작업 후 식사',location:area },[
      {...step('work',area,[item('workspace','Local Cafe',listing,area),item('meal','Dinner venue',meal,area)]), destinationCountry:country},
    ],[listing,meal]);
    assert.equal(new URL(card.items[0].url).hostname,'www.google.com');
    assert.deepEqual(card.items.map(item => item.url), ['https://www.google.com/search?q=Local%20Cafe', 'https://www.google.com/search?q=Dinner%20venue']);
  });
}


test('uses the consented area for a conversational date plan when AI misses its outing', async t => {
  const area = '서울특별시 화양동';
  const restaurantUrl = 'https://www.siksinhot.com/P/1233176';
  const region = {properties:{name:'화양동', city:'서울특별시', district:'광진구', osm_key:'place', extent:[126.99,37.51,127.01,37.49]},geometry:{coordinates:[127,37.5]}};
  const cafe = {properties:{name:'동네 카페', district:'광진구', osm_key:'amenity', osm_value:'cafe', osm_type:'N', osm_id:123},geometry:{coordinates:[127,37.5]}};
  const card = await prepare(t, {title:'데이트할거야'}, [{...step('date','데이트할거야',[
    item('outing','데이트','',area,{status:'given'}),
    item('meal','동네 식당',restaurantUrl,area,{authority:'directory'}),
  ]), destinationCountry:'KR'}], [restaurantUrl], '', area, params => params.has('bbox') ? [cafe] : [region]);
  assert.deepEqual(card.items.map(({field,name}) => [field,name]), [['outing','동네 카페'],['meal','동네 식당']]);
  assert.ok(card.items.every(result => new URL(result.url).hostname === 'm.search.naver.com'));
});

test('keeps a title-only date eligible for location recovery even when AI misclassifies it', async t => {
  const card = await prepare(t, {title:'데이트'}, [step('clarify','')]);
  assert.deepEqual(card, {question:'', needsArea:true, items:[advice]});
});

test('finds a date venue and restaurant around an explicit station without a district boundary', async t => {
  const station = {properties:{name:'예시역', city:'서울특별시', district:'한쪽동', osm_key:'highway', osm_value:'platform'},geometry:{coordinates:[127,37.5]}};
  const other = {properties:{...station.properties,name:'다른역',osm_key:'railway',osm_value:'station'},geometry:{coordinates:[128,37.5]}};
  const card = await prepare(t, {title:'예시역 데이트'}, [step('date','서울특별시 화양동')], [], '', '서울특별시 화양동', params => {
    if (!params.has('bbox')) {
      assert.equal(params.get('q'), '예시역');
      return [other, station];
    }
    const meal = params.get('osm_tag') === 'amenity:restaurant';
    return [{properties:{name:meal ? '역 앞 식당' : '역 앞 카페', city:'서울특별시', district:'맞은편동',
      osm_key:'amenity',osm_value:meal ? 'restaurant' : 'cafe',osm_type:'N',osm_id:meal ? 100 : 101},
      geometry:{coordinates:[127.001,37.501]}}];
  });
  assert.deepEqual(card.items.map(item => item.field), ['outing','meal']);
  assert.ok(card.items.every(item => new URL(item.url).hostname === 'm.search.naver.com'));
});

test('keeps sourced station-area venues whose street addresses omit the station', async t => {
  const result = await prepare(t, {title:'예시역 데이트'}, [step('date','예시역',[
    item('outing','갤러리 카페',cafe,'서울 예시동 1',{evidence:'예시역 2번 출구 도보 5분'}),
    item('meal','근처 식당',restaurant,'서울 예시동 2',{evidence:'예시역 2번 출구 인근'}),
  ])], [cafe,restaurant]);
  assert.deepEqual(result.items.map(item=>item.field), ['outing','meal']);
});

test('recovers the location requirement for affirmative date plans while preserving cancellations', async t => {
  const followUp = step('follow_up', '', [item('next_step','다음 일정을 확인해요','','',{status:'advice'})]);
  for (const title of ['데이트할거야', '데이트 할 거예요', '주말에 데이트할 예정', '데이트하기', '🔖 데이트 할 거예요']) {
    await t.test(title, async sub => {
      const card = await prepare(sub, {title}, [followUp]);
      assert.deepEqual(card, {question:'', needsArea:true, items:[advice]});
    });
  }
  await t.test('cancellation', async sub => {
    const card = await prepare(sub, {title:'데이트 안 할 거야'}, []);
    assert.deepEqual(card.items, []);
    assert.equal(card.needsArea, undefined);
  });
});

test('separates a generic cafe category from city and matches the localized venue address', async t => {
  const url = 'https://www.yelp.com/biz/example-cafe';
  const card = await prepare(t, {title:'뉴욕 카페'}, [step('meal','뉴욕 카페',[
    item('cafe','Example Cafe',url,'123 Example Ave, New York, NY',{authority:'directory'}),
  ])], [url]);
  assert.deepEqual(card.items.map(item => item.field), ['cafe']);
  assert.equal(new URL(card.items[0].url).hostname,'www.google.com');
});

test('uses the consented overseas area and ZIP for a cafe plan without a destination', async t => {
  const url = 'https://www.yelp.com/biz/example-coffee';
  const other = 'https://www.yelp.com/biz/wrong-neighborhood';
  const card = await prepare(t, {title:'카페 가기'}, [step('meal','',[
    item('cafe','Other Area',other,'New York, NY 10025',{authority:'directory'}),
    item('cafe','Local Coffee',url,'New York, NY 10003',{authority:'directory'}),
  ])], [url,other], '', 'NY 뉴욕 맨해튼 10003');
  assert.equal(card.items.length,1);
  assert.equal(card.items[0].name,'Local Coffee');
  assert.equal(new URL(card.items[0].url).hostname,'www.google.com');
});

test('recovers a plain movie outing from a misclassified response without showing a restaurant', async t => {
  const film = 'https://theater.example.org/movie/11';
  const card = await prepare(t, {title:'영화 보기'}, [step('meal','',[
    item('film','현재 상영작',film,'New York'), item('meal','식당',restaurant,'New York'),
  ])], [film,restaurant], '', 'New York');
  assert.deepEqual(card.items.map(item => item.field), ['film']);
});

test('suppresses movie listings by the destination market, independent of app language', async t => {
  const url = 'https://cinema.example.org/showtimes';
  const card = await prepare(t, {title:'뉴욕에서 영화 보기'}, [{...step('cinema','뉴욕',[
    item('film','Example Film',url,'뉴욕'),
    item('screening','19:00',url,'뉴욕'),
  ]), destinationCountry:'US'}], [url], '', '東京');
  assert.deepEqual(card.items, [advice]);
});

for (const [title, action] of [['면접 준비 미리미리', 'interview'], ['할건 해야지 daylight 홍보', 'task'], ['이력서 쓰기', 'task']]) {
  test('recovers a workspace for ' + title + ' when the model returns only advice', async t => {
    const region = { properties: { name:'화양동', city:'서울특별시', osm_key:'place', extent:[126.99,37.51,127.01,37.49] }, geometry:{ coordinates:[127,37.5] } };
    const venue = { properties: { name:'동네 카페', city:'서울특별시', district:'화양동', osm_key:'amenity', osm_value:'cafe', osm_type:'N', osm_id:123 }, geometry:region.geometry };
    const card = await prepare(t, {title}, [solo(action, title, [
      item('next_step', preparation, '', '', {status:'advice'}),
    ])], [], '', '서울특별시 화양동', params => params.has('bbox') ? [venue] : [region]);
    assert.equal(card.items[0].field, 'workspace');
    assert.equal(card.items[0].name, '동네 카페');
    assert.ok(card.items[0].url);
    assert.ok(card.items.some(entry => entry.field === 'next_step'));
  });
}

test('resume writing without an area waits for consent and still gives advice', async t => {
  const card = await prepare(t, {title:'이력서 쓰기'}, [solo('task','')]);
  assert.deepEqual(card, {question:'', needsArea:true, items:[areaAdvice]});
});

for (const title of ['집에서 이력서 쓰기', '면접 참석', '면접 준비 취소', '이력서 작성 피드백 회의', '현장 홍보', '홍보 행사 참석', '집에서 공부하기']) {
  test('does not force a new workspace for ' + title, async t => {
    const card = await prepare(t, {title}, [step('task','')]);
    assert.deepEqual(card, {question:'', items:[advice]});
  });
}

for (const [title,action] of [['공부하기','work'], ['면접 준비 미리미리','work'], ['할건 해야지 daylight 홍보','work'], ['이력서 쓰기','work'], ['일하기','task'], ['영어 공부하기','task'], ['작업','task']]) {
  test('keeps a verified nearby workspace even when the model labels the activity as its destination: ' + title, async t => {
    const card = await prepare(t, {title}, [solo(action, title, [
      item('workspace','햇살 카페',cafe,'서울 광진구 화양동'),
    ])], [cafe], '', '서울 광진구 화양동');
    assert.equal(card.items[0]?.field,'workspace');
    assert.equal(card.items[0]?.name,'햇살 카페');
  });
}

test('keeps the original work fallback for a district supplied separately', async t => {
  const card = await prepare(t, {title:'공부', location:'마포구'}, [solo('task','',[
    item('workspace','마포 열람실',cafe,'서울 마포구'),
  ])], [cafe], '', '성수');
  assert.equal(card.items[0]?.name,'마포 열람실');
});

for (const [title, destination] of [['할건 해야지 daylight 홍보', 'daylight'], ['면접 준비 미리미리', '면접']]) {
  test('requires web search and uses a cited listing for ' + title, async t => {
    const card = await prepare(t, {title}, [step('work', destination, [
      item('workspace', '잘못된 지역', restaurant, '부산 해운대구'),
      item('workspace', '검증된 카페', 'https://example.com/uncited', '서울 마포구', {sourceUrl:cafe}),
    ])], [cafe, restaurant], '', '서울 마포구');
    const request = JSON.parse(globalThis.fetch.mock.calls[0].arguments[1].body);
    assert.equal(request.tool_choice, 'required');
    assert.equal(JSON.parse(request.input).events[0].actionHint, 'work');
    assert.deepEqual(card.items.filter(i => i.field === 'workspace').map(entry => [entry.name,entry.url]), [['검증된 카페',naver('검증된 카페')]]);
    assert.equal(card.items.some(i => i.name === '잘못된 지역'),false);
    assert.equal(card.items[0].source, undefined);
  });
}

for (const [index, title] of ['앱 개발하기', '디자인 수정하기', '유튜브 영상 편집', '사업 아이디어 구상', '밀린 일 처리하기', '일본어 복습하기', '블로그 포스팅', 'Refactor the checkout flow'].entries()) {
  test('a semantic solo decision triggers a real lookup path without a work keyword: ' + title, async t => {
    const area = 'Example Town' + index;
    const geometry = {coordinates:[10,20]};
    const queries = [];
    const card = await prepare(t, {title}, [solo('task','')], [], '', area, params => {
      queries.push(params.get('q'));
      return params.has('bbox')
        ? [{geometry, properties:{name:'Reading Room', osm_type:'N', osm_id:123, osm_key:'amenity', osm_value:'cafe'}}]
        : [{geometry, properties:{name:area, osm_key:'place', extent:[9.99,20.01,10.01,19.99]}}];
    });
    const request = JSON.parse(globalThis.fetch.mock.calls[0].arguments[1].body);
    const schema = request.text.format.schema.properties.cards.items.properties.actions.items;
    assert.ok(schema.required.includes('workspaceNeed'));
    assert.equal(JSON.parse(request.input).events[0].actionHint, undefined);
    assert.deepEqual(queries, [area, 'cafe']);
    assert.deepEqual(card.items.map(i => [i.field,i.name]), [['workspace','Reading Room']]);
  });
}

test('a group session requests a meeting place without replacing the separate dinner', async t => {
  const card = await prepare(t, {title:'마포에서 시안 검토하고 저녁'}, [
    {...step('task','마포'), workspaceNeed:'group'},
    step('meal','마포',[item('meal','저녁 식당',restaurant,'서울 마포구')]),
  ], [restaurant], '', '부산', params => [{
    geometry:{coordinates:[10,20]},
    properties:params.has('bbox')
      ? {name:'대화 카페', osm_type:'N', osm_id:321, osm_key:'amenity', osm_value:'cafe'}
      : {name:'마포', osm_key:'place', extent:[9.99,20.01,10.01,19.99]},
  }]);
  assert.deepEqual(card.items.map(i=>[i.field,i.name]), [['meeting_place','대화 카페'],['meal','저녁 식당']]);
});

for (const [title, workspaceNeed] of [['집에서 영상 편집','fixed'], ['영상 편집 강의 취소','none'], ['예약한 회의실에서 발표 자료 다듬기','fixed']]) {
  test('does not look for a substitute when the venue decision is ' + workspaceNeed + ': ' + title, async t => {
    const card = await prepare(t, {title}, [{...step('work',''), workspaceNeed}], [], '', '서울 마포구');
    assert.equal(globalThis.fetch.mock.callCount(),1);
    assert.deepEqual(card.items,[advice]);
  });
}

test('semantic work without a destination waits for area consent', async t => {
  const card = await prepare(t, {title:'버그 원인 분석'}, [solo('task','')]);
  assert.equal(globalThis.fetch.mock.callCount(),1);
  assert.deepEqual(card, {question:'', needsArea:true, items:[advice]});
});

function scenarioTitles(filename) {
  const examples = readFileSync(new URL('../../docs/product/' + filename, import.meta.url), 'utf8');
  return [...examples.matchAll(/^- (.+)$/gm)].map(match => match[1]);
}
const deskTasks = scenarioTitles('workspace-scenarios.md');
const hobbies = scenarioTitles('hobby-scenarios.md');
test('work and hobby examples each cover 100 distinct titles without overlap', () => {
  assert.ok(new Set(deskTasks).size >= 100);
  assert.ok(new Set(hobbies).size >= 100);
  assert.equal(new Set([...deskTasks, ...hobbies]).size, deskTasks.length + hobbies.length);
});

for (const title of [...deskTasks, ...hobbies]) {
  test('searches for a workspace despite a generic task decision — ' + title, async t => {
    const area = '서울특별시 화양동';
    const geometry = { coordinates:[127,37.5] };
    const card = await prepare(t, {title}, [step('task','')], [], '', area, params => [{
      geometry, properties: params.has('bbox')
        ? params.get('osm_tag') === 'amenity:restaurant'
          ? {name:'동네 식당', osm_type:'N', osm_id:456, osm_key:'amenity', osm_value:'restaurant'}
          : {name:'동네 카페', osm_type:'N', osm_id:123, osm_key:'amenity', osm_value:'cafe'}
        : {name:'화양동', city:'서울특별시', osm_key:'place', extent:[126.99,37.51,127.01,37.49]},
    }]);
    const request = JSON.parse(globalThis.fetch.mock.calls[0].arguments[1].body);
    assert.equal(request.tool_choice, 'required');
    assert.equal(card.items[0]?.field, 'workspace');
    assert.equal(card.items[0].url, naver('동네 카페'));
    assert.equal(card.workspaceFallback, undefined);
    assert.equal(card.items[1].field, 'meal');
    assert.equal(card.items[1].url,naver('동네 식당'));
    assert.equal(card.mealFallback,undefined);
    assert.deepEqual(card.items[2],advice);
  });
}

for (const title of ['면접 준비', '이력서 보강', '노트북하기', '책 읽기']) {
  test('waits for area instead of guessing a location — ' + title, async t => {
    const card = await prepare(t, {title}, [step(title === '면접 준비' ? 'interview' : 'task','')]);
    assert.equal(globalThis.fetch.mock.callCount(), 1);
    assert.deepEqual(card, {question:'', needsArea:true, items:[areaAdvice]});
  });
}

for (const event of [
  {title:'집에서 책 읽기'}, {title:'도서관 좌석 예약'}, {title:'친구랑 뜨개 모임'},
  {title:'노트북 수리'}, {title:'피아노 연습'}, {title:'도예 수업'}, {title:'책 읽기 취소'},
  {title:'노트북 구매'}, {title:'책 반납하기'}, {title:'독서 모임'}, {title:'뜨개질 수업'},
  {title:'면접 준비',date:'2026-12-09'}, {title:'면접 준비',location:'우리집'},
  {title:'면접 준비',clarification:'집에서 할 거야'}, {title:'면접 준비물 확인'},
  {title:'면접 준비 취소'}, {title:'이력서 제출'}, {title:'온라인 면접 연습'},
  {title:'이력서 제출 마감'}, {title:'이력서 제출 여부 확인'}, {title:'이력서 작성 후 제출 취소'},
  {title:'재택으로 공고 확인 및 이력서 제출'}, {title:'집에서 이력서 준비하고 제출'},
  {title:'회사 방문해 이력서 검토 및 직접 제출'}, {title:'카페 어니언 성수점에서 공고 확인 및 이력서 제출'},
  {title:'이력서 준비 후 제출',date:'2026-12-09'}, {title:'공고 확인 및 이력서 제출',location:'사무실'},
  {title:'예약한 회의실에서 면접 준비'}, {title:'면접 참석'}, {title:'집에서 면접 준비'},
  {title:'성수역에서 면접 준비 취소'}, {title:'성수동에서 실제 면접 참석'},
  {title:'친구집에서 책 읽기'}, {title:'남자친구 면접 준비'},
]) {
  test('skips new workspace search — ' + JSON.stringify(event), async t => {
    const card = await prepare(t, event, [step('task','')], [], '', '서울 마포구');
    assert.equal(globalThis.fetch.mock.callCount(), 1);
    assert.deepEqual(card.items,[advice]);
  });
}

for (const [action, field] of [['fixed_work','workspace'], ['fixed_meeting','meeting_place'], ['meal','meal'], ['coffee','cafe'], ['appointment','venue'], ['pickup','pickup_location']]) {
  test('a named branch opens Naver Search when the country is omitted — ' + field, async t => {
    const name = '커피 & 빵 성수점';
    const card = await prepare(t, {title:name + ' 방문', location:name}, [
      {...step(action, name, [item(field, name, restaurant, name)]), destinationCountry:''},
    ], [restaurant], '', 'Tokyo');
    const result = card.items.find(entry => entry.field === field);
    assert.equal(result.url, naver(name));
    assert.ok(!JSON.stringify(card).includes('diningcode.com'));
  });
}

test('a foreign destination takes precedence over a Korean directory and nearby location', async t => {
  const name = 'Cafe + Tea 新宿店';
  const card = await prepare(t,{ title:'신주쿠역에서 식사',location:'신주쿠역' },[
    {...step('meal','신주쿠역',[item('meal',name,restaurant,'신주쿠역')]),destinationCountry:'jp'},
  ],[restaurant], '', '서울');
  assert.equal(card.items[0].url, google(name));
  assert.ok(!JSON.stringify(card).includes('diningcode.com'));
});

test('a map country code resolves an ambiguous location without a model country', async t => {
  const geometry = {coordinates:[127,37.5]};
  const card = await prepare(t, {title:'작업'}, [step('work','')], [], '', 'Central Park', params => [{
    geometry, properties: params.has('bbox')
      ? {name:'Coffee', countrycode:'KR', osm_type:'N', osm_id:321, osm_key:'amenity', osm_value:'cafe'}
      : {name:'Central Park', osm_key:'place', extent:[126.99,37.51,127.01,37.49]},
  }]);
  assert.equal(card.items[0].url, naver('Coffee'));
});

test('an explicit branch never opens DiningCode from hours, constraints or an old duplicate link', async t => {
  const name = '동네 커피 성수점';
  const card = await prepare(t,{ title:name + '에서 콘센트 자리 작업', location:name, savedUrl:restaurant },[
    {...step('fixed_work', name, [
      item('hours','09:00~20:00',restaurant,name),
      item('workspace',name,restaurant,name),
      item('constraint','콘센트 이용 가능',restaurant,name,{evidence:'콘센트'}),
    ],['hours','workspace','constraint']), destinationCountry:'KR'},
  ], [restaurant]);
  assert.deepEqual(card.items.map(i=>[i.field,i.url]), [
    ['hours',naver(name)], ['workspace',naver(name)], ['constraint',naver(name)],
  ]);
});

test('a separate directory citation for hours searches the chosen branch, not the time or nearby meal', async t => {
  const name = '카페 2호점';
  const card = await prepare(t,{ title:name + '에서 미팅',location:name },[
    step('fixed_meeting',name,[
      item('meeting_place',name,cafe,name),
      item('hours','07:00~21:00',restaurant,name),
      item('meal','식당','https://polle.com/place/abc',name),
    ]),
  ],[cafe,restaurant,'https://polle.com/place/abc']);
  assert.equal(card.items.find(i=>i.field === 'hours')?.url, naver(name));
});

for (const [country, name, search] of [['KR','카페 어니언 성수점',naver],['JP','Coffee 新宿店',google]]) {
  test('a named branch with only hours still gets its own search link in ' + country, async t => {
    const card = await prepare(t, {title:name+'에서 노트북 작업'}, [
      {...step('fixed_work',name,[item('hours','영업시간',restaurant,name)]), publicVenue:name, destinationCountry:country},
    ], [restaurant], '', '서울');
    assert.deepEqual(card.items.map(i=>[i.field,i.url]), [['workspace',search(name)],['hours',search(name)]]);
    assert.ok(!JSON.stringify(card).includes('diningcode.com'));
  });
}

test('a bare selected cafe does not get replaced by a nearby business', async t => {
  const name = '성수동 어니언';
  const card = await prepare(t, {title:name}, [
    {...step('coffee','성수동',[item('cafe','다른 가게',restaurant,'성수동')]),publicVenue:name,destinationCountry:'KR'},
  ], [restaurant]);
  assert.deepEqual(card.items,[{field:'cafe',name,detail:'',url:naver(name)}]);
});

for (const [title, field, search] of [
  ['도쿄 신주쿠 블루보틀에서 커피', 'cafe', google],
  ['타이베이 중정구 별빛다방에서 커피 마시기', 'cafe', google],
  ['카페 어니언 성수점에서 노트북 작업', 'workspace', naver],
]) {
  test('preserves the named branch even if the model returns just a task — ' + title, async t => {
    const card = await prepare(t, {title}, [step('task','')], [], '', '서울 성동구 성수동');
    const name = title.split('에서')[0];
    assert.deepEqual(card.items,[{field,name,detail:'',url:search(name)}]);
    assert.equal(globalThis.fetch.mock.callCount(),1);
  });
}

test('an overseas branch keeps the original name and country even if the model rewrites it', async t => {
  const name = '도쿄 신주쿠 블루보틀';
  const card = await prepare(t, {title:name+'에서 커피'}, [
    {...step('coffee','서울',[item('cafe','다른 카페',restaurant,'서울')]),publicVenue:'블루보틀 신주쿠점',destinationCountry:'KR'},
  ], [restaurant], '', '서울');
  assert.deepEqual(card.items,[{field:'cafe',name,detail:'',url:google(name)}]);
});

for (const event of [
  {title:'도쿄 신주쿠 친구집에서 커피'}, {title:'도쿄 신주쿠 사무실에서 커피'},
  {title:'도쿄 신주쿠 101호에서 커피'}, {title:'도쿄 신주쿠 블루보틀에서 커피 취소'},
  {title:'도쿄 신주쿠 블루보틀에서 커피', clarification:'안 갈 거야'},
  {title:'카페 헬리어드에서 체육관 모임 취소',date:'2026-12-09'},
  {title:'친구 집에서 체육관 모임',date:'2026-12-09'},
]) {
  test('does not create a selected venue from a private, cancelled or past plan — ' + JSON.stringify(event), async t => {
    const card = await prepare(t,event,[step('task','')],[],'','서울');
    assert.deepEqual(card.items,[advice]);
  });
}

for (const when of ['2026-12-09', today, date]) {
  test('keeps a named cafe for a sports group before and after midnight — '+when, async t => {
    const name = '카페 헬리어드';
    const card = await prepare(t,{title:name+'에서 체육관 모임',date:when},[
      step('follow_up','',[item('next_step','조언','','',{status:'advice'})]),
    ],[],'','서울 광진구');
    assert.deepEqual(card.items,[{field:'meeting_place',name,detail:'',url:naver(name)},
      {field:'next_step',name:'조언',detail:'',url:null}]);
    const input = JSON.parse(JSON.parse(globalThis.fetch.mock.calls[0].arguments[1].body).input);
    assert.equal(input.events[0].publicVenue,name);
    assert.equal(input.events[0].actionHint,'fixed_meeting');
  });
}

test('keeps the public branch and its cited hours but never adds a new meal to a past meeting',async t=>{
  const name = '카페 헬리어드';
  const card = await prepare(t,{title:name+'에서 체육관 모임',date:'2026-12-09'},[
    {...step('fixed_meeting',name,[item('hours','영업시간',restaurant,name),item('meal','다른 식당',cafe,name)]),destinationCountry:'KR'},
  ],[restaurant,cafe],'','서울 광진구');
  assert.deepEqual(card.items.map(i=>[i.field,i.url]),[['meeting_place',naver(name)],['hours',naver(name)]]);
});

for (const [event,area] of [
  [{title:'성수역에서 면접 준비'}, '성수역'],
  [{title:'서울 성동구 성수동에서 이력서 보강'}, '서울 성동구 성수동'],
  [{title:'화양동 책 읽기'}, '화양동'],
  [{title:'노트북하기',location:'광진구 화양동'}, '광진구 화양동'],
]) {
  test('uses the requested area for desk activities even without device location — ' + event.title, async t => {
    const card = await prepare(t,event,[step('task','')],[],'','',()=>[]);
    const request = JSON.parse(globalThis.fetch.mock.calls[0].arguments[1].body);
    assert.equal(request.tool_choice,'required');
    assert.equal(JSON.parse(request.input).nearbyArea, area);
    assert.equal(card.workspaceFallback,true);
    assert.equal(card.items[0].url,naver(area+' 작업하기 좋은 카페 검색'));
    assert.equal(card.needsArea,undefined);
  });
}

test('no search for an invented venue or the time itself when only a citation is available', async t => {
  const card = await prepare(t, {title:'업무 미팅'}, [
    {...step('fixed_meeting','',[item('hours','10:00',restaurant,'서울')]),publicVenue:'가공의 카페',destinationCountry:'KR'},
  ], [restaurant]);
  assert.equal(card.items.find(i=>i.field==='hours').url,null);
  assert.ok(!card.items.some(i=>i.url));
});

test('a failed workspace lookup abroad offers Google Search without exposing the title', async t => {
  const card = await prepare(t,{title:'이력서 보강'},[],[],'','도쿄 신주쿠',()=>[]);
  assert.equal(card.workspaceFallback,true);
  assert.equal(card.items[0].url,google('도쿄 신주쿠 작업하기 좋은 카페 검색'));
  assert.equal(card.items[1].url,google('도쿄 신주쿠 주변 식당 검색'));
  assert.deepEqual(card.items[2],advice);
});

const applicationSessions = [
  '공고 확인 및 이력서 제출', '이번 주 일요일 까지 마감인 공고 확인 및\n이력서 제출',
  '이력서 준비 하 수 있는데 까지 다하고 제출', '이력서 준비 할 수 있는데 까지 다하고 제출',
  '채용공고를 검토하고 자기소개서 수정 후 제출하기', '지원서 작성하고 온라인 접수',
];
for (const title of ['면접 준비','이력서 보강', ...applicationSessions]) {
  test('a desk session verifies workspaces and restaurants independently — '+title, async t => {
    const area = '서울 성동구 성수동';
    const workspace = 'https://place.map.kakao.com/872222';
    const card = await prepare(t,{title},[
      {...step('interview',title,[item('workspace','타지역 카페',cafe,'서울 광진구 화양동')]),workspaceNeed:'fixed'},
      {...step('task','',[item('workspace','성수 작업실',workspace,'서울 성동구 성수동2가')]),
        meals:[item('meal','타지역 식당',restaurant,'서울 광진구 화양동'),item('meal','점심 식당',restaurant,area)]},
    ],[cafe,workspace,restaurant],'',area);
    const body = JSON.parse(globalThis.fetch.mock.calls[0].arguments[1].body);
    assert.equal(body.tool_choice,'required');
    const {items, meals} = body.text.format.schema.properties.cards.items.properties.actions.items.properties;
    assert.deepEqual(items.items.properties.field.enum,['workspace']);
    assert.equal(items.maxItems,3);
    assert.deepEqual(meals.items.properties.field.enum,['meal']);
    assert.equal(meals.maxItems,2);
    assert.deepEqual(card.items.map(i=>[i.field,i.url]),[['workspace',naver('성수 작업실')],['meal',naver('점심 식당')],['next_step',null]]);
    assert.ok(!JSON.stringify(card).includes('diningcode.com'));
  });

  test('a failed local lookup is explicit, contains only a regional search and keeps the advice — '+title, async t => {
    const area = '서울 성동구 성수동';
    const card = await prepare(t,{title},[step('task','')],[],'',area,()=>[]);
    assert.equal(card.workspaceFallback,true);
    assert.equal(card.needsArea,undefined);
    const [workspace,meal,tip] = card.items;
    assert.match(workspace.detail,/확인하지 못/);
    assert.equal(workspace.url,naver(area+' 작업하기 좋은 카페 검색'));
    assert.ok(!decodeURIComponent(workspace.url).includes(title));
    assert.equal(card.mealFallback,true);
    assert.equal(meal.url,naver(area+' 주변 식당 검색'));
    assert.match(meal.detail,/확인하지 못/);
    assert.deepEqual(tip,advice);
  });

  test('no area means no location lookup or invented place despite a suggested branch — '+title, async t=>{
    const card = await prepare(t,{title},[{...step('fixed_work','서울',[item('workspace','잘못된 후보',restaurant,'서울')]),publicVenue:title}],[restaurant]);
    assert.equal(globalThis.fetch.mock.callCount(),1);
    assert.deepEqual(JSON.parse(globalThis.fetch.mock.calls[0].arguments[1].body).tools,[]);
    assert.deepEqual(card,{question:'',needsArea:true,items:[areaAdvice]});
  });
}

test('an unavailable workspace does not hide a verified restaurant for an application session', async t => {
  const area = '서울 성동구 성수동';
  const card = await prepare(t, {title:'공고 확인 및 이력서 제출'}, [{
    destinationCountry:'KR', items:[], meals:[item('meal','성수 식당',restaurant,area)],
  }],[restaurant],'',area,()=>[]);
  assert.equal(card.workspaceFallback,true);
  assert.equal(card.mealFallback,undefined);
  assert.deepEqual(card.items.map(i=>[i.field,i.url]),[['workspace',naver(area+' 작업하기 좋은 카페 검색')],['meal',naver('성수 식당')],['next_step',null]]);
});

test('an explicit station on a submission session overrides device location', async t => {
  const card = await prepare(t,{title:'성수역에서 공고 확인 및 이력서 제출'},[step('task','')],[],'','부산 해운대구',()=>[]);
  assert.equal(card.items[0].url,naver('성수역 작업하기 좋은 카페 검색'));
  assert.equal(card.items[1].url,naver('성수역 주변 식당 검색'));
});

test('retries only the missing workspace with an area, without sending the title or losing the verified meal', async t => {
  const area = '서울 광진구 화양동';
  const source = 'https://study.example.org/locations/1';
  const card = await prepare(t,{title:'이력서 준비 할 수 있는데 까지 다하고 제출'},[{
    destinationCountry:'KR',items:[],meals:[item('meal','동네 식당',restaurant,area)],
  }],[restaurant],'',area,()=>[],{
    sources:[source], result:{destinationCountry:'KR',workspace:[
      item('workspace','타지역',source,'서울 성동구 성수동 1',{detail:'열람실'}),
      item('workspace','출처 미확인',cafe,area),
      item('workspace','화양 서재',source,area+' 1',{detail:'열람실'}),
    ]},
  });
  const retry = JSON.parse(globalThis.fetch.mock.calls.at(-1).arguments[1].body);
  assert.deepEqual(JSON.parse(retry.input),{area,fields:['workspace']});
  assert.equal(card.workspaceFallback,undefined);
  assert.equal(card.mealFallback,undefined);
  assert.deepEqual(card.items.map(i=>[i.field,i.url]),[['workspace',naver('화양 서재')],['meal',naver('동네 식당')],['next_step',null]]);
});
