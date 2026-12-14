create extension if not exists pgcrypto;

create table if not exists public.rounds (
  round_id uuid primary key default gen_random_uuid(),
  start_time_utc timestamptz not null,
  multiplier numeric(12, 4) not null check (multiplier > 0),
  source text not null default 'Manual' check (source in ('Manual', 'Excel import')),
  notes text not null default '' check (char_length(notes) <= 500),
  import_batch_id uuid,
  created_at timestamptz not null default now()
);

create index if not exists rounds_start_time_idx
  on public.rounds (start_time_utc desc);

create table if not exists public.import_batches (
  batch_id uuid primary key default gen_random_uuid(),
  filename text not null,
  imported_at timestamptz not null default now(),
  timezone text not null,
  rows_seen integer not null check (rows_seen >= 0),
  rows_accepted integer not null check (rows_accepted >= 0),
  rows_rejected integer not null check (rows_rejected >= 0)
);

alter table public.rounds
  drop constraint if exists rounds_import_batch_id_fkey;
alter table public.rounds
  add constraint rounds_import_batch_id_fkey
  foreign key (import_batch_id) references public.import_batches (batch_id)
  on delete set null;

create table if not exists public.app_settings (
  setting_key text primary key default 'default' check (setting_key = 'default'),
  selected_timezone text not null default 'UTC',
  updated_at timestamptz not null default now()
);

insert into public.app_settings (setting_key)
values ('default')
on conflict (setting_key) do nothing;

alter table public.rounds enable row level security;
alter table public.import_batches enable row level security;
alter table public.app_settings enable row level security;

drop policy if exists "Authenticated users can manage rounds" on public.rounds;
create policy "Authenticated users can manage rounds"
  on public.rounds for all to authenticated
  using (true) with check (true);

drop policy if exists "Authenticated users can manage import batches" on public.import_batches;
create policy "Authenticated users can manage import batches"
  on public.import_batches for all to authenticated
  using (true) with check (true);

drop policy if exists "Authenticated users can manage app settings" on public.app_settings;
create policy "Authenticated users can manage app settings"
  on public.app_settings for all to authenticated
  using (true) with check (true);

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.rounds to authenticated;
grant select, insert, update, delete on public.import_batches to authenticated;
grant select, insert, update, delete on public.app_settings to authenticated;
