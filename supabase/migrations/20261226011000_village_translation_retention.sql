-- Extend the existing hourly retention job even when readers stop requesting translations.
create or replace function village_private.purge_expired() returns void language plpgsql set search_path='' as $$
begin
 delete from village_private.reports where created_at < now()-interval '30 days';
 delete from village_private.audit where occurred_at < now()-interval '90 days';
 delete from village_private.events where at_time < now()-interval '24 hours';
 delete from village_private.requests where created_at < now()-interval '24 hours';
 delete from village_private.translation_attempts where started_at<=now()-interval '24 hours';
 delete from village_private.sessions where expires_at<=now();
 delete from village_private.tickets where expires_at<=now();
end $$;
