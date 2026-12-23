-- Isolated local Supabase only. No persistent changes.
begin;
do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); doc uuid:=gen_random_uuid();
 code text; sk text:=repeat('a',64); ck text:=repeat('b',64);
begin
 update village_private.backend set released=false,digest=sha256(convert_to('isolated','UTF8'));
 insert into auth.users(id,is_anonymous) values (a,true),(b,true);
 perform set_config('request.jwt.claim.sub',a::text,true);
 if public.issue_village_ticket(doc) is not null or public.delete_my_daylight_account(true)
 then raise exception 'unapproved reader'; end if;
 insert into village_private.test_readers values (a);
 if village_private.visible_to(null,a,-1,false) or village_private.visible_to(b,a,-1,false)
 or village_private.visible_to(a,b,-1,false) or not village_private.visible_to(a,a,-1,false)
 then raise exception 'QA boundary'; end if;
 code:=public.issue_village_ticket(doc);
 perform set_config('request.headers','{}',true);
 if code is null or public.exchange_village_ticket(code,doc,sk,ck) then raise exception 'server guard'; end if;
 perform set_config('request.headers','{"x-village-service":"isolated"}',true);
 if not public.exchange_village_ticket(code,doc,sk,ck) or public.exchange_village_ticket(code,doc,sk,ck)
 then raise exception 'ticket replay'; end if;
 if not public.delete_my_daylight_account(true) then raise exception 'deletion failed'; end if; if exists(select from village_private.test_readers where owner_id=a)
 or exists(select from village_private.sessions where owner_id=a) or not exists(select from auth.users where id=b)
 then raise exception 'account cleanup'; end if;
 update village_private.backend set released=true;
 perform set_config('request.jwt.claim.sub',b::text,true);
 if public.issue_village_ticket(doc) is null then raise exception 'released'; end if;
end $test$;
rollback;
