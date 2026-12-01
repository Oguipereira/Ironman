create extension if not exists pgcrypto with schema extensions;

-- Área privada: não exposta pela API
create schema if not exists private;
revoke all on schema private from anon, authenticated;

create table private.owner (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table private.integrations (
  provider text primary key check (provider in ('strava','garmin')),
  client_id text,
  client_secret text,
  access_token text,
  refresh_token text,
  expires_at timestamptz,
  api_key text,
  athlete_name text,
  last_sync_at timestamptz,
  last_error text,
  updated_at timestamptz not null default now()
);

create table private.oauth_states (
  state text primary key,
  return_to text not null,
  created_at timestamptz not null default now()
);

create table private.config (key text primary key, value text not null);
insert into private.config(key, value)
values ('cron_secret', encode(extensions.gen_random_bytes(24), 'hex'));

-- Dono único do app
create or replace function public.is_owner()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from private.owner where user_id = auth.uid()) $$;

create or replace function public.claim_ownership()
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then return false; end if;
  if not exists (select 1 from private.owner) then
    insert into private.owner(user_id) values (auth.uid());
  end if;
  return exists (select 1 from private.owner where user_id = auth.uid());
end $$;

revoke execute on function public.claim_ownership() from public, anon;
grant execute on function public.claim_ownership() to authenticated;
revoke execute on function public.is_owner() from public, anon;
grant execute on function public.is_owner() to authenticated;

-- Plano dia a dia
create table public.plan_days (
  date date primary key,
  week int not null,
  phase text not null,
  week_type text not null,
  morning text not null,
  morning_sport text,
  morning_min int not null default 0,
  evening text not null,
  evening_sport text,
  evening_min int not null default 0,
  planned_min int generated always as (morning_min + evening_min) stored
);
create index on public.plan_days(week);

-- Atividades importadas
create table public.activities (
  id bigint generated always as identity primary key,
  source text not null check (source in ('strava','garmin')),
  external_id text not null,
  name text,
  sport text not null,
  raw_type text,
  start_time timestamptz not null,
  local_date date not null,
  duration_s int not null default 0,
  moving_s int,
  distance_m numeric,
  avg_hr numeric,
  max_hr numeric,
  elevation_m numeric,
  calories numeric,
  raw jsonb,
  created_at timestamptz not null default now(),
  unique (source, external_id)
);
create index on public.activities(local_date);
create index on public.activities(start_time);

-- Anotações do dia
create table public.day_logs (
  date date primary key references public.plan_days(date) on delete cascade,
  status text check (status in ('feito','parcial','nao')),
  rpe int check (rpe between 1 and 10),
  notes text,
  updated_at timestamptz not null default now()
);

create table public.sync_runs (
  id bigint generated always as identity primary key,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  provider text not null,
  inserted int not null default 0,
  status text not null default 'running',
  message text
);

alter table public.plan_days enable row level security;
alter table public.activities enable row level security;
alter table public.day_logs enable row level security;
alter table public.sync_runs enable row level security;

create policy "dono le plano" on public.plan_days for select to authenticated using ((select public.is_owner()));
create policy "dono le atividades" on public.activities for select to authenticated using ((select public.is_owner()));
create policy "dono le syncs" on public.sync_runs for select to authenticated using ((select public.is_owner()));
create policy "dono gerencia diario" on public.day_logs for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

-- Treinos sem duplicata: o Garmin manda para o Strava, então a mesma atividade chega duas vezes.
-- Fica a do Garmin; a do Strava só entra se não houver uma do Garmin começando até 3 min de diferença.
create view public.workouts with (security_invoker = on) as
select a.*
from public.activities a
where a.source = 'garmin'
   or not exists (
     select 1 from public.activities g
     where g.source = 'garmin'
       and g.start_time between a.start_time - interval '3 minutes' and a.start_time + interval '3 minutes'
   );

create view public.daily_summary with (security_invoker = on) as
select p.*,
  coalesce(w.done_min, 0) as done_min,
  coalesce(w.natacao_min, 0) as natacao_min,
  coalesce(w.bike_min, 0) as bike_min,
  coalesce(w.corrida_min, 0) as corrida_min,
  coalesce(w.forca_min, 0) as forca_min,
  coalesce(w.n_workouts, 0) as n_workouts,
  l.status, l.rpe, l.notes
from public.plan_days p
left join (
  select local_date,
    round(sum(duration_s) / 60.0)::int as done_min,
    round(sum(duration_s) filter (where sport = 'natacao') / 60.0)::int as natacao_min,
    round(sum(duration_s) filter (where sport = 'bike') / 60.0)::int as bike_min,
    round(sum(duration_s) filter (where sport = 'corrida') / 60.0)::int as corrida_min,
    round(sum(duration_s) filter (where sport = 'forca') / 60.0)::int as forca_min,
    count(*)::int as n_workouts
  from public.workouts group by local_date
) w on w.local_date = p.date
left join public.day_logs l on l.date = p.date;

create view public.weekly_summary with (security_invoker = on) as
select week, min(date) as start_date, max(date) as end_date, min(phase) as phase, min(week_type) as week_type,
  sum(planned_min)::int as planned_min, sum(done_min)::int as done_min,
  sum(natacao_min)::int as natacao_min, sum(bike_min)::int as bike_min,
  sum(corrida_min)::int as corrida_min, sum(forca_min)::int as forca_min
from public.daily_summary group by week;

grant select on public.workouts, public.daily_summary, public.weekly_summary to authenticated;
revoke all on public.workouts, public.daily_summary, public.weekly_summary from anon;
