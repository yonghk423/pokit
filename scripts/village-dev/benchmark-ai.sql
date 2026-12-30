-- Synthetic data in the disposable PostgreSQL cluster created by benchmark-ai.mjs.
insert into village_private.backend(digest,released) values (sha256('test'::bytea),true);
insert into auth.users values ('00000000-0000-0000-0000-000000000001',false,null);
insert into auth.sessions select gen_random_uuid(),id,null from auth.users;
insert into auth.mfa_amr_claims select id,'oauth' from auth.sessions;
insert into auth.identities select id,'apple' from auth.users;
insert into village_private.profiles(owner_id,nickname,consent_version) select id,'test',1 from auth.users;
insert into village_private.sessions(digest,document_id,owner_id,csrf_digest,expires_at,login_session)
  select sha256('token'::bytea),id,user_id,sha256('csrf'::bytea),now()+interval '1 hour',id from auth.sessions;
insert into village_private.cafe_ai_config(verifier) values (sha256('meter'::bytea));
insert into village_private.cafe_ai(reader) select id from auth.users;

create function bench_chat(op text, args jsonb, baseline boolean default false) returns jsonb
language sql as $$
  select case when baseline then public.village_cafe_ai_before('meter',encode(digest,'hex'),document_id,encode(csrf_digest,'hex'),op,args)
    else public.village_cafe_ai('meter',encode(digest,'hex'),document_id,encode(csrf_digest,'hex'),op,args) end
  from village_private.sessions
$$;
do $$
declare
  greet jsonb := '{"model":"gpt-5.4-mini","greeting":true}';
  previous jsonb;
  current_state jsonb;
  turns jsonb;
  cards boolean;
  before_bytes integer;
  after_bytes integer;
begin
  foreach cards in array array[false,true] loop
    select jsonb_agg(jsonb_build_object(
      'question','오늘 읽은 책 이야기 '||i,
      'answer','어떤 장면이 가장 기억에 남았나요? 그 장면을 같이 떠올려 봐요.',
      'at',date_trunc('second',now())) ||
      case when cards then '{"entry":{"source":"yes24","book":{"itemId":123,"title":"예시 도서","author":"작가","coverUrl":"https://example.org/image.jpg","link":"https://www.yes24.com/product/123"}}}'::jsonb
        else '{}'::jsonb end order by i) into turns from generate_series(1,10) i;
    update village_private.cafe_ai set history=turns;
    previous := bench_chat('reserve',greet,true);
    assert previous->'history'=turns;
    perform bench_chat('finish',previous||'{"micro":1}',true);
    current_state := bench_chat('reserve',greet);
    assert current_state->>'model'='gpt-5.4-mini';
    assert current_state->'history'=(select jsonb_agg(e-'at'-'entry' order by pos)
      from jsonb_array_elements(turns) with ordinality as t(e,pos) where pos>6);
    assert bench_chat('read','{}')->'history'=turns;
    before_bytes := octet_length(previous::text);
    after_bytes := octet_length(current_state::text);
    raise notice 'cards=% JSONB bytes % -> % (-% percent)', cards,before_bytes,after_bytes,
      round(100.0*(before_bytes-after_bytes)/before_bytes,2);
    assert bench_chat('reserve',greet)->>'error'='busy';
    perform bench_chat('finish',current_state||'{"micro":1,"item":{"question":"q","answer":"a"}}');
    assert jsonb_array_length(bench_chat('read','{}')->'history')=10;
    assert bench_chat('read','{}')#>'{history,0}'=turns->1;
  end loop;
  perform bench_chat('clear','{}');
  perform bench_chat('preference','{"text":"fiction"}');
  current_state := bench_chat('reserve',greet);
  assert current_state->>'model'='gpt-5.4-mini';
  perform bench_chat('finish',current_state||'{"micro":1}');
  perform bench_chat('preference','{"text":""}');
  update village_private.cafe_ai set history=jsonb_build_array(jsonb_build_object('at',now()-interval '31 days'));
  current_state := bench_chat('reserve',greet);
  assert current_state->>'model'='gpt-5.4-nano' and current_state->'history'='[]';
  assert exists(select from village_private.cafe_meter where id=(current_state->>'reservation')::uuid and model='gpt-5.4-nano');
  perform bench_chat('clear','{}');
  perform bench_chat('finish',current_state||'{"micro":45,"item":{"question":"q","answer":"a"}}');
  assert bench_chat('read','{}')->'history'='[]';
  assert bench_chat('finish',current_state||'{"micro":45}') is null;
  current_state := bench_chat('reserve','{"model":"gpt-5.4-mini"}');
  assert current_state->>'model'='gpt-5.4-mini';
  perform bench_chat('finish',current_state||'{"micro":1}');
  update village_private.cafe_ai_config set daily=0;
  assert bench_chat('reserve',greet)->>'error'='limit';
  update village_private.cafe_ai_config set daily=20,monthly_micro=0;
  assert bench_chat('reserve',greet)->>'error'='limit';
end $$;

insert into village_private.posts(owner_id,source,item_id,book,nickname,reason,locale)
  select id,'yes24',42,'{}','test','book','en' from auth.users;
insert into village_private.translations(post_id,target,translation) values (1,'ko','책');
create function bench_locked() returns boolean language sql as $$
  select exists(select from pg_locks where pid=pg_backend_pid() and locktype='advisory'
                 and classid=259440 and objid=2 and granted)
$$;
set "request.headers" to '{"x-village-service":"test","x-village-network":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}';
alter role anon set "request.headers" to '{"x-village-service":"test","x-village-network":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}';
do $$
begin
  assert public.village_translate_before(1,'ko',encode(sha256('book'::bytea),'hex'))->>'text'='책';
  assert bench_locked();
end $$;
do $$
begin
  assert public.village_translate(1,'ko',encode(sha256('book'::bytea),'hex'))->>'text'='책';
  assert not bench_locked();
  assert public.village_translate(1,'ja',encode(sha256('book'::bytea),'hex')) ? 'lease';
  assert bench_locked();
end $$;
analyze;
