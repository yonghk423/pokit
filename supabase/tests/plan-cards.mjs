import test from 'node:test';
import assert from 'node:assert/strict';
import { preparePlanCards } from '../functions/daily-recommendation/planCards.ts';
import { hikingDaylight } from '../functions/daily-recommendation/hikingDaylight.ts';
import { planFields } from '../functions/daily-recommendation/planCardTypes.ts';

const date = '2026-12-12';
const today = '2026-12-10';
const cafe = 'https://place.map.kakao.com/32819';
const restaurant = 'https://www.diningcode.com/profile.php?rid=R801';
const trail = 'https://park.example.org/trails/412';
const almanac = 'https://astro.example.org/solar?year=2026&month=12';
const item = (field, name, url, venueArea, overrides = {}) => ({
  field, name, url, venueArea, sourceUrl: url, status: 'verified', authority: 'official', forDate: date, detail: '', ...overrides,
});
const step = (action, destination, items = [], fieldOrder = []) => ({action, destination, items, fieldOrder});

// Fixtures describe the semantic output. Exercise source validation and card assembly without a live model.
async function prepare(t, event, actions, sources = [], question = '', nearbyArea = '') {
  const provider = t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (String(url).includes('.wikipedia.org/')) return Response.json({query:{pages:[]}});
    assert.equal(url, 'https://api.openai.com/v1/responses');
    const request = JSON.parse(init.body);
    const input = JSON.parse(request.input);
    assert.equal(input.events.length, 1);
    if (event.savedUrl) assert.equal(request.input.includes(event.savedUrl), false);
    return Response.json({status: 'completed', output: [
      {type: 'web_search_call', action: {sources: sources.map(url => ({url}))}},
      {type: 'message', content: [{type: 'output_text', text: JSON.stringify({cards: [{index: 0, actions, question, questionKind: question ? 'ambiguous_name' : 'none', questionSubject: question ? event.title : ''}]})}]},
    ]});
  });
  const [card] = await preparePlanCards([{date, time: '', ...event}], 'ko', 'test-key', today, nearbyArea);
  assert.equal(provider.mock.calls.filter(call => call.arguments[0] === 'https://api.openai.com/v1/responses').length, 1);
  return card;
}

test('combines workspace, advice and dinner in order, carrying forward the destination', async t => {
  const card = await prepare(t, {title: '신촌 출발, 망원에서 원고 편집을 마치고 저녁'}, [
    step('work', '망원', [item('workspace', '작업 카페', cafe, '서울 망원동', {detail: '콘센트 좌석 이용'}),
      item('next_step', '안쪽 작업석을 이용하세요.', '', '', {status: 'advice'})]),
    step('meal', '', [item('meal', '저녁 식당', restaurant, '망원동')]),
  ], [cafe, restaurant], '', '대전 서구');
  assert.deepEqual(card.items.map(x => [x.field, x.url]), [['workspace',cafe],['next_step',null],['meal',restaurant]]);
});

test('keeps destination-specific stops and rejects generic content, unsourced URLs and origin-area venues', async t => {
  const article = 'https://magazine.example.com/work-better';
  const card = await prepare(t, {title: '전주에서 회의하고 부산으로 이동해서 저녁'}, [
    step('meeting', '전주', [item('meeting_place', '회의 팁', article, '전주'), item('meal', '전주 한식', restaurant, '전주')]),
    step('meal', '부산', [item('meal', '전주 한식', restaurant, '전주'), item('meal', '부산 식당', cafe, '부산')]),
  ], [restaurant, article], '', '서울');
  assert.deepEqual(card.items.map(x => [x.field, !!x.missing, x.url]), [['meeting_place',true,null], ['meal',false,restaurant], ['meal',true,null]]);
});

test('combines movie, showtime and meal, preserves a known film and rejects the wrong date', async t => {
  const card = await prepare(t, {title: '광주에서 달빛 영화 데이트'}, [
    step('cinema_date', '광주', [
      item('film', '달빛', '', '', {status:'given'}),
      item('screening', '17:00', trail, '광주', {forDate:'2026-12-11'}),
      item('meal','영화관 옆 식당',restaurant,'광주'),
    ]),
  ], [restaurant, trail]);
  assert.deepEqual(card.items.map(x => [x.field, x.name, !!x.missing]), [['film','달빛',false], ['screening','',true], ['meal','영화관 옆 식당',false]]);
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
  assert.deepEqual(card.items.map(x => [x.field,x.name]), [['sunrise','07:35'],['route','대청봉 탐방로'],['weather',''],['sunset','']]);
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
  assert.deepEqual(card.items.map(x => [x.field,!!x.missing]), [['event_schedule',true],['assembly',true],['start_time',true]]);
  assert.equal(card.question,'어느 지역의 대회인가요?');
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

test('an unresolved workspace never falls back to free-standing productivity advice or an invented constraint', async t => {
  const card = await prepare(t, {title:'도서관 근처에서 일하기', location:'마포', time:'13:00'}, [
    step('work','',[
      item('workspace','일하기','','',{status:'given'}),
      item('next_step','집중력을 높여 보세요.','','',{status:'advice'}),
      item('constraint','정확한 출발 시각','','',{status:'missing',evidence:''}),
      item('meal','근처 식당',restaurant,'마포'),
    ]),
  ], [restaurant], '', '부산');
  assert.deepEqual(card.items.map(x => [x.field,!!x.missing]), [['workspace',true],['meal',false]]);
});

test('preserves each explicit verified or missing user constraint in the same card', async t => {
  const card = await prepare(t,{title:'서면에서 6인 미팅, 휠체어 접근 필요'},[step('meeting','서면',[
    item('constraint','6인 좌석',cafe,'서면',{evidence:'6인'}),
    item('constraint','접근성','','',{status:'missing',evidence:'휠체어 접근'}),
  ])],[cafe]);
  assert.deepEqual(card.items.filter(x => x.field === 'constraint').map(x => [x.name,!!x.missing]), [['6인 좌석',false],['휠체어 접근',true]]);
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
