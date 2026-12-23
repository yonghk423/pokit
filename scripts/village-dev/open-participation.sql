-- First launch only. Run manually in the Daylight production database after
-- reviewing the operator runbook. Refuse unexpected data or permissions.
begin;
set local lock_timeout='4s';
do $check$
begin
 if exists(select from village_private.test_readers)
 or exists(select from village_private.posts)
 or exists(select from village_private.sessions)
 or not exists(select from cron.job where jobname='village-retention' and active)
 or not exists(select from village_private.policy where mode='on')
 or not exists(select from village_private.backend where released=false and length(digest)=32)
 or has_function_privilege('anon','public.delete_my_daylight_account(boolean)','execute')
 or has_schema_privilege('authenticated','village_ops','usage')
 or has_schema_privilege('anon','village_private','usage')
 then raise exception 'Unexpected pre-launch state. No changes applied.'; end if;
 perform village_private.purge_expired();
 update village_private.backend set released=true where not released;
end $check$;
commit;
select released, mode from village_private.backend cross join village_private.policy;
