-- Retain the schedule for a possible rollback, without sending photo cleanup requests.
select cron.alter_job(jobid, active := false)
from cron.job
where active
  and jobname in ('hero-ai-result-cleanup', 'yourday-ai-result-cleanup', 'daylight-ai-result-cleanup')
  and command ~ '/functions/v1/(hero|yourday|daylight)-ai/cleanup';
