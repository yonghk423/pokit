-- Preserve the job and its schedule, along with all previously generated data.
select cron.alter_job(jobid, active := false)
from cron.job
where active
  and jobname = 'netflix-weekly-picks'
  and command like '%/functions/v1/daily-recommendation/netflix-refresh%';
