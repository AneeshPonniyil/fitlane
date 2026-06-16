-- Migration: Create core Fitlane tables, enums, and RLS policies

-- Ensure UUID generation function is available
create extension if not exists "pgcrypto";

-- Enums
create type gender_enum as enum ('male','female','other');
create type goal_enum as enum ('weight_loss','stay_fit','muscle_build','weight_gain');
create type diet_enum as enum ('vegetarian','non_veg','eggetarian','jain');
create type activity_enum as enum ('sedentary','light','moderate','active','very_active');
create type client_status_enum as enum ('active','archived');
create type plan_status_enum as enum ('draft','active');
create type pose_enum as enum ('front','side','back');
create type reminder_type_enum as enum ('daily_workout','weekly_weigh_in','plan_published');
create type channel_enum as enum ('whatsapp');

-- Trainers (profile tied to auth.users.id)
create table if not exists trainers (
  id uuid primary key default gen_random_uuid(),
  name text,
  email text,
  phone text,
  logo_url text,
  intake_token uuid default gen_random_uuid(),
  plan_tier text default 'free',
  created_at timestamptz default now()
);

-- Clients
create table if not exists clients (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null,
  name text,
  gender gender_enum,
  age int,
  height_cm numeric,
  weight_kg numeric,
  phone text,
  goal goal_enum,
  diet_preference diet_enum,
  activity_level activity_enum,
  medical_notes text,
  access_token uuid default gen_random_uuid(),
  status client_status_enum default 'active',
  created_at timestamptz default now(),
  foreign key (trainer_id) references trainers(id) on delete cascade
);

-- Plans
create table if not exists plans (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null,
  month date not null,
  status plan_status_enum default 'draft',
  generated_by text,
  calories int,
  protein_g int,
  carbs_g int,
  fat_g int,
  workout_json jsonb,
  diet_json jsonb,
  progression_note text,
  created_at timestamptz default now(),
  published_at timestamptz,
  foreign key (client_id) references clients(id) on delete cascade
);

-- Progress logs
create table if not exists progress_logs (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null,
  log_date date,
  weight_kg numeric,
  measurements jsonb,
  notes text,
  created_at timestamptz default now(),
  foreign key (client_id) references clients(id) on delete cascade
);

-- Progress photos
create table if not exists progress_photos (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null,
  photo_url text,
  pose pose_enum,
  taken_on date,
  created_at timestamptz default now(),
  foreign key (client_id) references clients(id) on delete cascade
);

-- Workout completions
create table if not exists workout_completions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null,
  plan_id uuid not null,
  workout_date date,
  day_label text,
  completed boolean default false,
  exercises_done jsonb,
  created_at timestamptz default now(),
  foreign key (client_id) references clients(id) on delete cascade,
  foreign key (plan_id) references plans(id) on delete cascade
);

-- Reminders
create table if not exists reminders (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null,
  client_id uuid,
  type reminder_type_enum,
  channel channel_enum,
  send_time time,
  active boolean default true,
  created_at timestamptz default now(),
  foreign key (trainer_id) references trainers(id) on delete cascade,
  foreign key (client_id) references clients(id) on delete cascade
);

-- Enable Row Level Security and policies

-- Trainers: owner only
alter table trainers enable row level security;
create policy "trainers_owner" on trainers
  for all
  using (id = auth.uid())
  with check (id = auth.uid());

-- Clients: owner only (trainer_id must equal auth.uid())
alter table clients enable row level security;
create policy "clients_owner" on clients
  for all
  using (trainer_id = auth.uid())
  with check (trainer_id = auth.uid());

-- Plans: owner if the client belongs to the trainer
alter table plans enable row level security;
create policy "plans_owner" on plans
  for all
  using (
    exists (select 1 from clients c where c.id = plans.client_id and c.trainer_id = auth.uid())
  )
  with check (
    exists (select 1 from clients c where c.id = plans.client_id and c.trainer_id = auth.uid())
  );

-- Progress logs: owner via client
alter table progress_logs enable row level security;
create policy "progress_logs_owner" on progress_logs
  for all
  using (
    exists (select 1 from clients c where c.id = progress_logs.client_id and c.trainer_id = auth.uid())
  )
  with check (
    exists (select 1 from clients c where c.id = progress_logs.client_id and c.trainer_id = auth.uid())
  );

-- Progress photos: owner via client
alter table progress_photos enable row level security;
create policy "progress_photos_owner" on progress_photos
  for all
  using (
    exists (select 1 from clients c where c.id = progress_photos.client_id and c.trainer_id = auth.uid())
  )
  with check (
    exists (select 1 from clients c where c.id = progress_photos.client_id and c.trainer_id = auth.uid())
  );

-- Workout completions: owner via client
alter table workout_completions enable row level security;
create policy "workout_completions_owner" on workout_completions
  for all
  using (
    exists (select 1 from clients c where c.id = workout_completions.client_id and c.trainer_id = auth.uid())
  )
  with check (
    exists (select 1 from clients c where c.id = workout_completions.client_id and c.trainer_id = auth.uid())
  );

-- Reminders: trainer-only
alter table reminders enable row level security;
create policy "reminders_trainer_only" on reminders
  for all
  using (trainer_id = auth.uid())
  with check (trainer_id = auth.uid());

-- Notes:
-- - The "public client link" flow should be implemented via a trusted server route
--   that uses the service_role key to look up a client's published plan by access_token
--   and return only that client's plan. Do not expose service_role to the browser.


-- End of migration
