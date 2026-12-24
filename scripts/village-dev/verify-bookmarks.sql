-- Run only with the isolated Village fixture database.
begin;
do $test$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid();
  doc uuid := gen_random_uuid();
  target bigint; n bigint; saved jsonb; result jsonb; cursor_note jsonb;
  scope jsonb := '{"scope":"bookmarks"}';
begin
  insert into auth.users(id,is_anonymous) values(a,true),(b,true),(c,true);
  insert into village_private.profiles(owner_id,nickname,consent_version)
    values(a,'Alice',1),(b,'Belle',1),(c,'Chris',1);
  update village_private.backend set digest=sha256(convert_to('isolated','UTF8'));
  perform set_config('request.headers','{"x-village-service":"isolated"}',true);
  insert into village_private.sessions
    select sha256(convert_to(s,'UTF8')),doc,uid,sha256(convert_to('c','UTF8')),now()+interval '1 hour'
    from (values ('reader',a),('writer',b),('other',c)) x(s,uid);
  insert into village_private.posts(owner_id,source,item_id,book,nickname,reason,locale)
    select b,'yes24',i,'{}','Belle','pick '||i,'en' from generate_series(1,23) i;
  select min(id) into target from village_private.posts where owner_id=b;
  saved := jsonb_build_object('id',target,'bookmarked',true);
  if public.village_feed('bookmark',saved,doc,'reader','bad') is not null
     or public.village_feed('bookmark',saved,doc,'writer','c')->>'error' is distinct from 'forbidden'
     or public.village_feed('bookmark',saved-'bookmarked',doc,'reader','c')->>'error' is distinct from 'invalid'
  then raise exception 'bookmark validation'; end if;
  for n in select id from village_private.posts where owner_id=b order by id limit 21 loop
    result:=public.village_feed('bookmark',jsonb_build_object('id',n,'bookmarked',true),doc,'reader','c');
    if result->>'bookmarked' is distinct from 'true' then raise exception 'bookmark %',result; end if;
  end loop;
  perform public.village_feed('bookmark',saved,doc,'reader','c');
  if (select count(*) from village_private.bookmarks where owner_id=a)<>21
     or public.village_feed('list',scope,doc,'other','c')->'posts' is distinct from '[]'::jsonb
     or public.village_feed('public','{}',null,null,null)->'posts'->0 ? 'bookmarked'
  then raise exception 'duplicate or disclosure'; end if;
  result:=public.village_feed('list',scope,doc,'reader','c');
  if result->>'hasMore' is distinct from 'true' or jsonb_array_length(result->'posts')<>20
    or exists(select from jsonb_array_elements(result->'posts') p where p->>'bookmarked' is distinct from 'true')
  then raise exception 'filter before pagination'; end if;
  cursor_note:=result->'posts'->19;
  result:=public.village_feed('list',scope||jsonb_build_object('before',jsonb_build_object(
    'time',cursor_note->>'createdAt','id',cursor_note->>'id')),doc,'reader','c');
  if result->>'hasMore' is distinct from 'false' or result->'posts'->0->>'id' is distinct from target::text
  then raise exception 'second page %',result; end if;
  perform public.village_feed('bookmark',saved||'{"bookmarked":false}'::jsonb,doc,'reader','c');
  if exists(select from village_private.bookmarks where owner_id=a and post_id=target)
    or not exists(select from village_private.posts where id=target)
  then raise exception 'unbookmark'; end if;
  perform public.village_feed('bookmark',saved,doc,'reader','c');
  perform public.village_feed('hide',saved,doc,'reader','c');
  if public.village_feed('bookmark',saved,doc,'reader','c')->>'error' is distinct from 'missing'
     or public.village_feed('list',scope,doc,'reader','c')->>'hasMore' is distinct from 'false'
  then raise exception 'hidden'; end if;
  scope := '{"scope":"hidden"}';
  perform public.village_feed('unhide',saved,doc,'other','c');
  if public.village_feed('unhide',saved,doc,'reader','bad') is not null
     or public.village_feed('list',scope,doc,'other','c')->'posts' is distinct from '[]'::jsonb
     or public.village_feed('list',scope,doc,'reader','c')->'posts'->0->>'id' is distinct from target::text
  then raise exception 'hidden isolation'; end if;
  update village_private.posts set moderated=true where id=target;
  if public.village_feed('list',scope,doc,'reader','c')->'posts' is distinct from '[]'::jsonb
  then raise exception 'moderated'; end if;
  update village_private.posts set moderated=false where id=target;
  perform public.village_feed('unhide',saved,doc,'reader','c');
  if public.village_feed('list',scope,doc,'reader','c')->'posts' is distinct from '[]'::jsonb
     or public.village_feed('bookmark',saved,doc,'reader','c')->>'bookmarked' is distinct from 'true'
  then raise exception 'restore'; end if;
  perform public.village_feed('hide',jsonb_build_object('id',n),doc,'reader','c');
  scope := '{"scope":"bookmarks"}';
  delete from village_private.posts where id=target;
  if exists(select from village_private.bookmarks where post_id=target) then raise exception 'post cascade'; end if;
  perform public.village_feed('block',jsonb_build_object('id',n),doc,'reader','c');
  if public.village_feed('list',scope,doc,'reader','c')->'posts' is distinct from '[]'::jsonb
  then raise exception 'blocked'; end if;
  if public.village_feed('list','{"scope":"hidden"}',doc,'reader','c')->'posts' is distinct from '[]'::jsonb
  then raise exception 'blocked author leaked through hidden tab'; end if;
  perform public.village_feed('activity','{"confirm":true}',doc,'reader','c');
  if exists(select from village_private.bookmarks where owner_id=a) then raise exception 'activity'; end if;
end
$test$;
rollback;
