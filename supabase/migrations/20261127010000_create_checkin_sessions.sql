-- Additive migration: persist live check-in drafts and previews in Supabase
-- rather than local server/.data/state.json. Rows are created lazily when a
-- signed-in user starts a check-in and expire via expires_at TTL cleanup.

create table if not exists checkin_sessions (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  week_start date not null,
  week_end date not null,
  release_id text not null,
  revision integer not null default 0,
  answers jsonb not null default '[]'::jsonb,
  note text not null default '',
  retake_id uuid,
  retake_revision integer,
  submissions jsonb not null default '{}'::jsonb,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists checkin_sessions_user_week_idx
  on checkin_sessions (user_id, week_start, expires_at);

create index if not exists checkin_sessions_expires_idx
  on checkin_sessions (expires_at);

alter table checkin_sessions enable row level security;

create policy "own checkin sessions" on checkin_sessions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
