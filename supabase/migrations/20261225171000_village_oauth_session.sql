-- A provider on a user record does not establish how this particular session
-- started. Require Supabase's OAuth authentication record at every private use.
create or replace function village_private.signed_in(reader uuid, sid uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select village_private.admitted(reader) and exists (
    select from auth.users u
    join auth.sessions s on s.user_id=u.id and s.id=sid
    join auth.mfa_amr_claims a on a.session_id=s.id and a.authentication_method='oauth'
    join auth.identities i on i.user_id=u.id
    where u.id=reader and u.is_anonymous is false
      and i.provider in ('google','apple')
      and (s.not_after is null or s.not_after > now())
      and (u.banned_until is null or u.banned_until <= now())
  )
$$;
revoke all on function village_private.signed_in(uuid,uuid) from public, anon, authenticated;
