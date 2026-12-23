begin;
do $verify$
declare
 b uuid := gen_random_uuid();
 a uuid := gen_random_uuid(); doc uuid := gen_random_uuid(); result jsonb;
begin
 insert into auth.users(id,is_anonymous) values(a,true);
 update village_private.backend set digest=sha256(convert_to('isolated','UTF8'));
 perform set_config('request.headers','{"x-village-service":"isolated"}',true);
 insert into village_private.sessions values(sha256(convert_to('s','UTF8')),doc,a,sha256(convert_to('c','UTF8')),now()+interval '1 hour');
 result:=public.village_feed('rename','{"nickname":"새봄"}',doc,'s','c');
 if result->>'error' is distinct from 'consent' then raise exception 'missing consent %',result; end if;
 result:=public.village_feed('rename','{"nickname":"새봄","create":true,"consent":true,"consentVersion":1}',doc,'s','c');
 if result->>'nickname' is distinct from '새봄' then raise exception 'creation %',result; end if;
 result:=public.village_feed('list','{}',doc,'s','c');
 if result->>'nickname' is distinct from '새봄' or exists(select from village_private.posts where owner_id=a) then raise exception 'reload %',result; end if;
 result:=public.village_feed('public','{}',null,null,null);
 if result ? 'nickname' then raise exception 'public disclosure'; end if;
 insert into auth.users(id,is_anonymous) values(b,true);
 insert into village_private.profiles(owner_id,nickname,consent_version) values(b,'Leaf',1);
 result:=public.village_feed('rename','{"nickname":" LEAF "}',doc,'s','c');
 if result->>'error' is distinct from 'nicknameTaken' or
    (select nickname from village_private.profiles where owner_id=a) is distinct from '새봄'
 then raise exception 'rename conflict %',result; end if;
 result:=public.village_feed('rename','{"nickname":"새봄"}',doc,'s','c');
 if result->>'nickname' is distinct from '새봄' then raise exception 'own nickname %',result; end if;
 delete from village_private.profiles where owner_id=a;
 result:=public.village_feed('rename','{"nickname":"Leaf","create":true,"consent":true,"consentVersion":1}',doc,'s','c');
 if result->>'error' is distinct from 'nicknameTaken' or exists(select from village_private.profiles where owner_id=a)
 then raise exception 'registration conflict %',result; end if;
 result:=public.village_feed('rename','{"nickname":"가을","create":true,"consent":true,"consentVersion":1}',doc,'s','c');
 if result->>'nickname' is distinct from '가을' then raise exception 'retry %',result; end if;
end $verify$;
rollback;
