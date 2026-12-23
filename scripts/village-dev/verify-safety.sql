-- Isolated local Supabase only. Roll back fixtures, mode and test backend hash.
begin;
do $verify$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); doc uuid:=gen_random_uuid();
 entry jsonb; result jsonb; pk bigint; x int; tag text:=repeat('a',64);
begin
 if has_schema_privilege('authenticated','village_ops','usage')
 or has_function_privilege('anon','village_ops.manage(text,bigint,text)','execute')
 or has_function_privilege('anon','public.delete_my_daylight_account(boolean)','execute')
 or has_table_privilege('village_moderator','village_private.reports','select')
 or has_table_privilege('authenticated','village_private.posts','update')
 then raise exception 'invalid grants'; end if;
 insert into auth.users(id,is_anonymous) values(a,true),(b,false);
 update village_private.backend set digest=sha256(convert_to('isolated','UTF8'));
 perform set_config('request.headers',jsonb_build_object('x-village-service','isolated','x-village-network',tag)::text,true);
 insert into village_private.sessions values(sha256(convert_to('s','UTF8')),doc,a,sha256(convert_to('c','UTF8')),now()+interval '1 hour');
 insert into village_private.profiles(owner_id,nickname,consent_version) values(b,'QA',1);
 for x in 1..3 loop
   entry:=jsonb_build_object('entry',jsonb_build_object('source','yes24','book',jsonb_build_object(
     'title','fixture','itemId',x,'link','https://www.yes24.com/product/goods/'||x)),
     'nickname','QA','reason','hello','locale','ko','consent',true,'consentVersion',1,'key',lpad(x::text,32,'0'));
   if x=1 then
     result:=public.village_feed('publish',entry,doc,'s','c');
     if result->>'error' is distinct from 'nicknameTaken'
       or exists(select from village_private.posts where owner_id=a)
       or exists(select from village_private.profiles where owner_id=a)
     then raise exception 'first post bypassed nickname uniqueness %',result; end if;
   end if;
   entry:=entry || '{"nickname":"QA Reader"}'::jsonb;
   result:=public.village_feed('publish',entry,doc,'s','c');
   if x<3 and jsonb_array_length(result->'posts') is distinct from 1 then raise exception 'publish failed %',result->>'error'; end if;
 end loop;
 if result->>'error' is distinct from 'limited' or (result->>'retryAfter')::int not between 1 and 60 then raise exception 'minute limit';end if;
 update village_private.events set at_time=now()-interval '2 hours' where owner_id=a;
 insert into village_private.events(owner_id,operation,at_time)
 select a,'publish',now()-interval '2 hours' from generate_series(1,8);
 result:=public.village_feed('publish',entry,doc,'s','c');
 if result->>'error' is distinct from 'limited' or (result->>'retryAfter')::int<70000 then raise exception 'day limit';end if;
 update village_private.events set at_time=now()-interval '25 hours' where owner_id=a;
 result:=public.village_feed('publish',entry,doc,'s','c');
 if jsonb_array_length(result->'posts') is distinct from 1 then raise exception 'window expiry';end if;
 insert into village_private.events(owner_id,operation,network) select b,'publish',tag from generate_series(1,59);
 if village_private.wait_seconds(a,'publish',tag)<1 then raise exception 'network limit'; end if;
 insert into village_private.posts(owner_id,source,item_id,book,nickname,reason,locale)
  select b,'yes24',i,'{}','QA','paging','ko' from generate_series(1,38) i;
 for x in 1..31 loop
   select id into pk from village_private.posts where owner_id=b and item_id=x;
   result:=public.village_feed('heart',jsonb_build_object('id',pk,'liked',true,'key',lpad(x::text,32,'0')),doc,'s','c');
   if x<=30 and (result->'posts'->0->>'likes') is distinct from '1' then raise exception 'like %',x;end if;
 end loop;
 if result->>'error' is distinct from 'limited' then raise exception 'heart limit';end if;
 select id into pk from village_private.posts where owner_id=b and item_id=30;
 result:=public.village_feed('heart',jsonb_build_object('id',pk,'liked',true,'key',repeat('d',32)),doc,'s','c');
 if (result->'posts'->0->>'likes') is distinct from '1' then raise exception 'desired state'; end if;
 result:=public.village_feed('heart',jsonb_build_object('id',pk,'liked',false,'key',repeat('f',32)),doc,'s','c');
 if (result->'posts'->0->>'likes') is distinct from '0' then raise exception 'undo';end if;
 if (select count(*) from village_private.events where owner_id=a and operation='heart')<>30 then raise exception 'counted cancellation'; end if;
 insert into village_private.blocks(owner_id,blocked_id) values(a,b);
 result:=public.village_feed('list','{}',doc,'s','c');
 if jsonb_array_length(result->'posts') is distinct from 3 or result->>'hasMore'<>'false' then raise exception 'filter before limit';end if;
 insert into village_private.reports(post_id,reporter_id,author_id,kind,reason,snapshot,created_at)
 values(pk,a,b,'post','spam','expired',now()-interval '31 days'),(pk,a,b,'nickname','abuse','current',now()-interval '29 days');
 insert into village_private.audit(operator_name,operation,occurred_at) values('fixture','test',now()-interval '91 days');
 perform village_private.purge_expired();
 if (select count(*) from village_private.reports where reporter_id=a)<>1 or exists(select from village_private.audit where operator_name='fixture') then raise exception 'retention'; end if;
 perform set_config('request.jwt.claim.sub',b::text,true);
 if public.delete_my_daylight_account(true) then raise exception 'non-anonymous allowed'; end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 if not public.delete_my_daylight_account(true) then raise exception 'deletion failed'; end if;
 if exists(select from village_private.sessions where owner_id=a)
 or exists(select from village_private.hearts where owner_id=a)
 or exists(select from village_private.blocks where owner_id=a)
 or exists(select from village_private.profiles where owner_id=a)
 or exists(select from village_private.reports where reporter_id=a)
 or exists(select from village_private.posts where owner_id=a)
 or (select count(*) from village_private.posts where owner_id=b)<>38
 then raise exception 'unsafe account removal'; end if;
 raise notice 'PASS grants, publish 2/min and 10/24h, network threshold, heart 30/min with undo, filter before paging, expiry and account boundary';
end $verify$;
rollback;
