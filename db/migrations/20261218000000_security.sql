-- Security additions: owner/staff roles, two-step sign-in (authenticator app),
-- recovery codes, a sign-in log, and remembered devices for new-device alerts.

alter table auth.users
  add column role text not null default 'staff' check (role in ('owner', 'staff')),
  -- The owner can switch an account off without editing the invite list.
  add column disabled_at timestamptz,
  -- Authenticator secret, AES-256-GCM encrypted with a key derived from AUTH_SECRET
  -- (api/_lib/totp.mjs). Set while setting up; active once totp_enabled_at is set.
  add column totp_secret text check (length(totp_secret) <= 200),
  add column totp_enabled_at timestamptz,
  -- The last 30-second step accepted, so a code can never be used twice.
  add column totp_last_step bigint;

-- The first confirmed account becomes the owner. If there is none yet, the first
-- account to confirm its email becomes the owner instead (api/auth/[action].mjs).
update auth.users set role = 'owner'
 where id = (select id from auth.users where email_confirmed_at is not null order by created_at limit 1);

-- A public id for each session (the token hash never leaves the server), plus what
-- the Security page shows: where and on what device it was signed in.
alter table auth.sessions
  add column id uuid not null default gen_random_uuid() unique,
  add column ip text check (length(ip) <= 100),
  add column user_agent text check (length(user_agent) <= 400);

-- Single-use backup codes for when the phone is lost. Only hashes are stored.
create table auth.recovery_codes (
  code_hash text primary key check (length(code_hash) = 64),
  user_id uuid not null references auth.users(id) on delete cascade,
  used_at timestamptz
);
create index recovery_codes_user on auth.recovery_codes(user_id);

-- Password accepted, waiting for the authenticator code (5 minutes, 5 tries).
create table auth.pending_logins (
  token_hash text primary key check (length(token_hash) = 64),
  user_id uuid not null references auth.users(id) on delete cascade,
  attempts int not null default 0,
  expires_at timestamptz not null
);
create index pending_logins_expiry on auth.pending_logins(expires_at);

-- Browsers each account has signed in from. A sign-in from one not on this list
-- emails the account holder.
create table auth.devices (
  user_id uuid not null references auth.users(id) on delete cascade,
  device_hash text not null check (length(device_hash) = 64),
  user_agent text check (length(user_agent) <= 400),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (user_id, device_hash)
);

-- Sign-ins, failed attempts and security changes. Kept for 400 days.
create table auth.events (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null,
  email text check (length(email) <= 320),
  event text not null check (length(event) between 1 and 60),
  ip text check (length(ip) <= 100),
  user_agent text check (length(user_agent) <= 400),
  detail jsonb,
  created_at timestamptz not null default now()
);
create index events_recent on auth.events(created_at desc);
create index events_user on auth.events(user_id, created_at desc);

revoke all on all tables in schema auth from public;
