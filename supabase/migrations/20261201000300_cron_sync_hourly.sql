create extension if not exists pg_net;
create extension if not exists pg_cron;

create or replace function private.trigger_sync()
returns bigint language sql security definer set search_path = ''
as $$
  select net.http_post(
    url := 'https://bpsfeayoyhspxjrnatcc.supabase.co/functions/v1/api/sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select value from private.config where key = 'cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$$;

select cron.schedule('sync-strava-garmin', '7 * * * *', 'select private.trigger_sync()');
