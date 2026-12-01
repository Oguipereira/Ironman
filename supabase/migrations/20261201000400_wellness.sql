-- Aplicado no projeto em 4 etapas (wellness_raw_and_days, refresh_wellness_stub,
-- refresh_wellness, wellness_ignore_negative). Para recriar do zero, rode na ordem
-- as definições abaixo; a versão completa da função está no banco:
--   select pg_get_functiondef('private.refresh_wellness'::regproc);
create table if not exists private.garmin_raw (
  kind text not null, start_date date not null, end_date date not null,
  body jsonb, fetched_at timestamptz not null default now(),
  primary key (kind, start_date, end_date)
);
create table if not exists public.wellness_days (
  date date primary key,
  sleep_s int, deep_s int, light_s int, rem_s int, awake_s int, sleep_score int,
  sleep_start timestamptz, sleep_end timestamptz,
  resting_hr int, avg_stress int, max_stress int,
  rest_stress_s int, low_stress_s int, medium_stress_s int, high_stress_s int,
  bb_high int, bb_low int, bb_charged int, bb_drained int,
  hrv_last_night int, hrv_weekly_avg int, hrv_status text, steps int,
  updated_at timestamptz not null default now()
);
alter table public.wellness_days enable row level security;
-- create policy "dono le descanso" on public.wellness_days for select to authenticated using ((select public.is_owner()));
update public.activities set sport = 'forca' where raw_type = 'indoor_cardio';
