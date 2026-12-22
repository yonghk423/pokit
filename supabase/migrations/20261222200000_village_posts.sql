-- Original editions only. All stored fields are explicitly selected below.
create table village_private.posts (
 id bigint generated always as identity primary key,
 owner_id uuid not null references auth.users on delete cascade,
 source text not null check(source in ('yes24','apple-books')),
 item_id bigint not null check(item_id between 1 and 9007199254740991),
 book jsonb not null,
 nickname text not null check(length(nickname) between 2 and 10),
 reason text not null check(length(reason) between 1 and 120),
 created_at timestamptz not null default now(),
 unique(owner_id,source,item_id)
);
create table village_private.hearts (
 post_id bigint references village_private.posts on delete cascade,
 owner_id uuid references auth.users on delete cascade,
 primary key(post_id,owner_id)
);
alter table village_private.posts enable row level security;
alter table village_private.hearts enable row level security;
revoke all on village_private.posts,village_private.hearts from public, anon, authenticated;

create function public.village_feed(action text, data jsonb, doc uuid, token text, csrf text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid;
 src text;
 b jsonb;
 item bigint;
 post_key bigint;
 media text;
 address text;
 result jsonb;
begin
 if action is null or action not in ('public','list','publish','heart','remove') then return null; end if;
 if action <> 'public' then
   select owner_id into actor from village_private.sessions
    where document_id=doc and digest=sha256(convert_to(token,'UTF8'))
      and csrf_digest=sha256(convert_to(csrf,'UTF8')) and expires_at>clock_timestamp();
   if actor is null then return null; end if;
 end if;
 if action='publish' then
   src:=data->'entry'->>'source';
   b:=data->'entry'->'book';
   item:=(b->>'itemId')::bigint;
   media:=coalesce(b->>'coverUrl','');
   address:=b->>'link';
   if data->'consent' is distinct from 'true'::jsonb
      or coalesce(length(trim(b->>'title')),0) not between 1 and 500
      or length(b->>'author')>300 or length(address)>2048 or length(media)>2048
      or coalesce(trim(data->>'reason'),'')='' or (data->>'reason') ~ '[[:cntrl:]]'
      or (data->>'nickname') ~ '[[:cntrl:]]'
      or not coalesce(
        (src='yes24' and address ~* ('^https://([a-z0-9-]+[.])*yes24[.]com/product/goods/'||item||'/?([?#].*)?$')
         and (media='' or media ~ '^https://([a-zA-Z0-9-]+[.])*yes24[.]com/'))
        or (src='apple-books' and address ~ ('^https://books[.]apple[.]com/([^?#]*/)?id'||item||'/?([?#].*)?$')
         and (media='' or media ~ '^https://([a-zA-Z0-9-]+[.])*mzstatic[.]com/')),false)
   then return jsonb_build_object('error','invalid'); end if;
   insert into village_private.posts(owner_id,source,item_id,book,nickname,reason)
   values(actor,src,item,jsonb_strip_nulls(jsonb_build_object('title',b->>'title','itemId',item,
      'author',coalesce(b->>'author',''),'coverUrl',media,'link',address,
      'totalPages',case when b->>'totalPages' ~ '^[1-9][0-9]{0,6}$' then (b->>'totalPages')::int end)),
      trim(data->>'nickname'),trim(data->>'reason'))
   on conflict(owner_id,source,item_id) do nothing;
   if not found then return jsonb_build_object('error','duplicate'); end if;
 elsif action='heart' then
   post_key:=(data->>'id')::bigint;
   if data->'liked'='true'::jsonb then
     insert into village_private.hearts values(post_key,actor) on conflict do nothing;
   elsif data->'liked'='false'::jsonb then
     delete from village_private.hearts where post_id=post_key and owner_id=actor;
   else return jsonb_build_object('error','invalid'); end if;
 elsif action='remove' then
   delete from village_private.posts where id=(data->>'id')::bigint and owner_id=actor;
   if not found then return null; end if;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object(
    'id',p.id::text,'nickname',p.nickname,'reason',p.reason,'createdAt',p.created_at,
    'entry',jsonb_build_object('source',p.source,'book',p.book),
    'likes',(select count(*) from village_private.hearts h where h.post_id=p.id),
    'liked',exists(select 1 from village_private.hearts h where h.post_id=p.id and h.owner_id=actor),
    'mine',coalesce(p.owner_id=actor,false)) order by p.id desc),'[]'::jsonb) into result
 from (select * from village_private.posts where id<coalesce((data->>'before')::bigint,9223372036854775807) order by id desc limit 20) p;
 return jsonb_build_object('posts',result);
exception when data_exception or integrity_constraint_violation then
 return jsonb_build_object('error','invalid');
end $$;
revoke all on function public.village_feed(text,jsonb,uuid,text,text) from public;
grant execute on function public.village_feed(text,jsonb,uuid,text,text) to anon;
