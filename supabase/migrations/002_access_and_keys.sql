-- Run this once in the Supabase SQL Editor if you already installed an earlier version.
-- New installs already get these tables from schema.sql.

-- A household's own Claude API key, stored encrypted. Only the server can read it.
create table if not exists household_secrets (
  household_id uuid primary key references households(id) on delete cascade,
  anthropic_key_enc text not null,
  key_last4 text,
  updated_at timestamptz not null default now()
);
alter table household_secrets enable row level security;

-- Requests to use this site. Only the server can read or change them.
create table if not exists access_requests (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  note text,
  status text not null default 'pending' check (status in ('pending','approved','denied')),
  token text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  decided_at timestamptz
);
alter table access_requests enable row level security;
