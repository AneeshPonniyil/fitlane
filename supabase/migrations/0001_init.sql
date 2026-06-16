-- ============================================================================
-- Fitlane initial schema + Row Level Security
-- SPEC.md §2 (data model) and §4 (access control).
-- RLS is enabled on EVERY table. Deny by default. Child tables check ownership
-- through their parent client. The public client link is NOT expressed here --
-- it is served by a dedicated server route using the service-role key, scoped
-- to one access_token (SPEC §4).
-- ============================================================================

-- ---- Enums --------------------------------------------------------------
create type gender_t          as enum ('male', 'female', 'other');
create type goal_t            as enum ('weight_loss', 'stay_fit', 'muscle_build', 'weight_gain');
create type diet_pref_t       as enum ('vegetarian', 'non_veg', 'eggetarian', 'jain');
create type activity_t        as enum ('sedentary', 'light', 'moderate', 'active', 'very_active');
create type client_status_t   as enum ('active', 'archived', 'pending');
create type plan_status_t     as enum ('draft', 'active');
create type plan_source_t     as enum ('ai', 'manual');
create type plan_tier_t       as enum ('free', 'pro');
create type photo_pose_t      as enum ('front', 'side', 'back');
create type reminder_type_t   as enum ('daily_workout', 'weekly_weigh_in', 'plan_published');
create type reminder_chan_t   as enum ('whatsapp');

-- ---- trainers (profile linked 1:1 to auth.users) ------------------------
create table trainers (
  id            uuid primary key references auth.users(id) on delete cascade,
  name          text,
  email         text,
  phone         text,
  logo_url      text,                               -- paid: shown on client view
  intake_token  uuid not null default gen_random_uuid(),  -- v1.5 self-intake
  plan_tier     plan_tier_t not null default 'free',
  created_at    timestamptz not null default now()
);

-- ---- clients ------------------------------------------------------------
create table clients (
  id              uuid primary key default gen_random_uuid(),
  trainer_id      uuid not null references trainers(id) on delete cascade,
  name            text not null,
  gender          gender_t,
  age             int,
  height_cm       numeric,
  weight_kg       numeric,
  phone           text,
  goal            goal_t,
  diet_preference diet_pref_t,
  activity_level  activity_t,
  medical_notes   text,
  access_token    uuid not null default gen_random_uuid(),  -- unguessable client link
  status          client_status_t not null default 'active',
  created_at      timestamptz not null default now()
);
create index clients_trainer_idx on clients(trainer_id);
create unique index clients_access_token_idx on clients(access_token);

-- ---- plans --------------------------------------------------------------
create table plans (
  id               uuid primary key default gen_random_uuid(),
  client_id        uuid not null references clients(id) on delete cascade,
  month            date not null,                   -- first day of plan month
  status           plan_status_t not null default 'draft',
  generated_by     plan_source_t not null default 'ai',
  calories         int,
  protein_g        int,
  carbs_g          int,
  fat_g            int,
  workout_json     jsonb,
  diet_json        jsonb,
  progression_note text,
  created_at       timestamptz not null default now(),
  published_at     timestamptz
);
create index plans_client_idx on plans(client_id);

-- ---- progress_logs ------------------------------------------------------
create table progress_logs (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null references clients(id) on delete cascade,
  log_date      date not null default current_date,
  weight_kg     numeric,
  measurements  jsonb,
  notes         text,
  created_at    timestamptz not null default now()
);
create index progress_logs_client_idx on progress_logs(client_id);

-- ---- progress_photos (v1.5) ---------------------------------------------
create table progress_photos (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null references clients(id) on delete cascade,
  photo_url     text not null,                       -- private storage; signed URLs only
  pose          photo_pose_t,
  taken_on      date,
  created_at    timestamptz not null default now()
);
create index progress_photos_client_idx on progress_photos(client_id);

-- ---- workout_completions (v1.5 adherence) -------------------------------
create table workout_completions (
  id             uuid primary key default gen_random_uuid(),
  client_id      uuid not null references clients(id) on delete cascade,
  plan_id        uuid not null references plans(id) on delete cascade,
  workout_date   date not null default current_date,
  day_label      text,
  completed      boolean not null default false,
  exercises_done jsonb,
  created_at     timestamptz not null default now()
);
create index workout_completions_client_idx on workout_completions(client_id);

-- ---- reminders (v1.5 WhatsApp nudges) -----------------------------------
create table reminders (
  id          uuid primary key default gen_random_uuid(),
  trainer_id  uuid not null references trainers(id) on delete cascade,
  client_id   uuid references clients(id) on delete cascade,  -- null = all clients
  type        reminder_type_t not null,
  channel     reminder_chan_t not null default 'whatsapp',
  send_time   time,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
create index reminders_trainer_idx on reminders(trainer_id);

-- ============================================================================
-- Row Level Security  (SPEC §4)
-- ============================================================================

-- Enable RLS on every table. With RLS on and no matching policy, the table
-- returns nothing -> deny by default.
alter table trainers            enable row level security;
alter table clients             enable row level security;
alter table plans               enable row level security;
alter table progress_logs       enable row level security;
alter table progress_photos     enable row level security;
alter table workout_completions enable row level security;
alter table reminders           enable row level security;

-- trainers: a trainer reads/updates only their own profile row.
create policy "own profile select" on trainers
  for select using (id = auth.uid());
create policy "own profile update" on trainers
  for update using (id = auth.uid()) with check (id = auth.uid());
create policy "own profile insert" on trainers
  for insert with check (id = auth.uid());

-- clients: owner-only.
create policy "own clients" on clients
  for all
  using (trainer_id = auth.uid())
  with check (trainer_id = auth.uid());

-- plans: reachable only if the parent client belongs to you.
create policy "own plans" on plans
  for all
  using (exists (select 1 from clients c where c.id = plans.client_id and c.trainer_id = auth.uid()))
  with check (exists (select 1 from clients c where c.id = plans.client_id and c.trainer_id = auth.uid()));

-- progress_logs: ownership through parent client.
create policy "own progress_logs" on progress_logs
  for all
  using (exists (select 1 from clients c where c.id = progress_logs.client_id and c.trainer_id = auth.uid()))
  with check (exists (select 1 from clients c where c.id = progress_logs.client_id and c.trainer_id = auth.uid()));

-- progress_photos: ownership through parent client.
create policy "own progress_photos" on progress_photos
  for all
  using (exists (select 1 from clients c where c.id = progress_photos.client_id and c.trainer_id = auth.uid()))
  with check (exists (select 1 from clients c where c.id = progress_photos.client_id and c.trainer_id = auth.uid()));

-- workout_completions: ownership through parent client.
create policy "own workout_completions" on workout_completions
  for all
  using (exists (select 1 from clients c where c.id = workout_completions.client_id and c.trainer_id = auth.uid()))
  with check (exists (select 1 from clients c where c.id = workout_completions.client_id and c.trainer_id = auth.uid()));

-- reminders: filter on trainer_id directly.
create policy "own reminders" on reminders
  for all
  using (trainer_id = auth.uid())
  with check (trainer_id = auth.uid());

-- ============================================================================
-- Auto-create a trainers profile row when an auth user signs up (SPEC §4).
-- SECURITY DEFINER so the trigger can insert despite RLS.
-- ============================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.trainers (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
