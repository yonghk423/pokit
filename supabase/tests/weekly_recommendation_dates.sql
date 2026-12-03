begin;
do $test$
declare
  test_user uuid := gen_random_uuid();
  first_claim record;
  other_claim record;
begin
  insert into auth.users(id) values (test_user);
  select * into first_claim from public.claim_weekly_recommendations(test_user, 'ko', '2027-01-01');
  if first_claim.start_day <> date '2026-12-28' or not first_claim.owned then
    raise exception 'Expected the first request on Friday to claim the preceding Monday';
  end if;
  select * into other_claim from public.claim_weekly_recommendations(test_user, 'ko', '2027-01-03');
  if other_claim.lease <> first_claim.lease or other_claim.owned then
    raise exception 'Sunday must reuse the same weekly batch';
  end if;
  select * into other_claim from public.claim_weekly_recommendations(test_user, 'ko', '2027-01-04');
  if other_claim.start_day <> date '2027-01-04' or not other_claim.owned then
    raise exception 'Monday must start the next weekly batch';
  end if;
end $test$;
rollback;
