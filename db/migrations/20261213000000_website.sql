-- SJ Sunrise website on plain Postgres (Neon). Replaces Firebase (Firestore + Auth).
--
-- The API (api/*.mjs) connects as the database owner. Nothing here is reachable
-- from the browser directly: there is no Neon Data API, and every table has
-- row-level security switched on with no policies, so even a mistakenly exposed
-- role would read nothing. Sign-in, sessions and tokens follow sjss-accounts.

create schema auth;
revoke all on schema auth from public;

-- Admin accounts. Sign-up is limited to the invite list in ALLOWED_SIGNUP_EMAILS.
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(btrim(email)) and length(email) between 3 and 320),
  password_hash text not null,
  email_confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Only a SHA-256 hash of each session or email token is stored; the raw token
-- lives only in the admin's cookie or email link.
create table auth.sessions (
  token_hash text primary key check (length(token_hash) = 64),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index sessions_user on auth.sessions(user_id);
create index sessions_expiry on auth.sessions(expires_at);

create table auth.email_tokens (
  token_hash text primary key check (length(token_hash) = 64),
  user_id uuid not null references auth.users(id) on delete cascade,
  purpose text not null check (purpose in ('confirm_email', 'reset_password')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index email_tokens_user on auth.email_tokens(user_id, purpose);
create index email_tokens_expiry on auth.email_tokens(expires_at);

-- Fixed-window counters for sign-in, sign-up, email and enquiry throttling.
create table auth.rate_limits (
  key text primary key,
  window_start timestamptz not null,
  hits int not null
);

revoke all on all tables in schema auth from public;

-- ── Site content ─────────────────────────────────────────────────────────
-- One JSON document per section, the same shape the admin panel edits. The API
-- validates every document before it is written (api/_lib/content.mjs).
create table public.site_content (
  doc text primary key check (doc in ('projects', 'services', 'team', 'certificates', 'home')),
  data jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

-- Every save keeps the previous version: the admin Activity page reads this,
-- and a bad edit can be rolled back by copying an older row back.
create table public.content_history (
  id bigint generated always as identity primary key,
  doc text not null,
  action text not null check (length(action) between 1 and 300),
  data jsonb not null,
  changed_by uuid references auth.users(id) on delete set null,
  changed_at timestamptz not null default now()
);
create index content_history_recent on public.content_history(changed_at desc);

-- ── Bookings and enquiries ───────────────────────────────────────────────
-- Saved before WhatsApp opens, so a request is never lost if the message is
-- not sent (popup blocked, WhatsApp not installed, visitor changes their mind).
create table public.enquiries (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('booking', 'quote')),
  name text not null check (length(name) between 1 and 120),
  phone text check (length(phone) <= 40),
  area text check (length(area) <= 160),
  property_type text check (length(property_type) <= 60),
  work text[] not null default '{}',
  visit_date date,
  visit_slot text check (visit_slot in ('morning', 'midday', 'afternoon')),
  notes text check (length(notes) <= 2000),
  lang text not null default 'en' check (lang in ('en', 'ms')),
  status text not null default 'new' check (status in ('new', 'contacted', 'booked', 'done', 'spam')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
create index enquiries_recent on public.enquiries(created_at desc);
create index enquiries_open on public.enquiries(status) where status in ('new', 'contacted');

alter table public.site_content enable row level security;
alter table public.content_history enable row level security;
alter table public.enquiries enable row level security;
revoke all on all tables in schema public from public;
