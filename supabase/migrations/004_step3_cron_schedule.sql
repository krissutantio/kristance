-- Kristance Step 3 Cron Schedule TEMPLATE
-- IMPORTANT: Replace <YOUR_PROJECT_REF> and <YOUR_CRON_SECRET> in the Supabase SQL Editor.
-- NEVER commit your real CRON_SECRET back into Git!

create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'kristance-hourly-prompts') then
    perform cron.unschedule('kristance-hourly-prompts');
  end if;
end;
$$;

select cron.schedule(
  'kristance-hourly-prompts',
  '0 * * * *',
  $$
  select net.http_post(
    url := 'https://<YOUR_PROJECT_REF>.supabase.co/functions/v1/kristance-scheduler',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', '<YOUR_CRON_SECRET>'
    ),
    body := '{"action":"hourly_tick"}'::jsonb
  );
  $$
);
