-- Home Inventory: run this whole file once in the Supabase SQL Editor.
-- Before or after, create a PRIVATE storage bucket named "photos".

create extension if not exists "pgcrypto";

-- Households: one per family or business
create table households (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  is_business boolean not null default false,
  language text not null default 'en',
  default_currency text not null default 'AED',
  owner_id uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

-- Members: the owner plus sub-accounts
create table members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','member')),
  display_name text,
  created_at timestamptz not null default now(),
  unique (household_id, user_id)
);

-- Spaces: Home or Business inside a household
create table spaces (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('home','business'))
);

-- Boxes with a unique QR code
create table boxes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  space_id uuid references spaces(id) on delete set null,
  label text not null,
  qr_code text not null unique default encode(gen_random_bytes(6), 'hex'),
  photo_path text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

-- Asset categories (the ERPNext list lives here)
create table categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  name text not null,
  in_erpnext boolean not null default false,
  unique (household_id, name)
);

-- Items. An item with a parent_id is a component of an assembly.
create table items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  space_id uuid references spaces(id) on delete set null,
  box_id uuid references boxes(id) on delete set null,
  parent_id uuid references items(id) on delete cascade,
  is_assembly boolean not null default false,
  name text not null,
  brand text,
  model text,
  serial_number text,
  category_id uuid references categories(id) on delete set null,
  specs jsonb not null default '{}'::jsonb,
  notes text,
  purchase_date date,
  purchase_price numeric(14,2),
  currency text,
  shop text,
  warranty_end date,
  asset_tag text,
  supplier_name text,
  photo_paths text[] not null default '{}',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

-- Bills attached to items
create table bills (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  item_id uuid not null references items(id) on delete cascade,
  photo_path text not null,
  bill_date date,
  amount numeric(14,2),
  currency text,
  warranty_terms text,
  raw_extract jsonb,
  created_at timestamptz not null default now()
);

-- Phone notification subscriptions
create table push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subscription jsonb not null,
  created_at timestamptz not null default now()
);

create index on items (household_id);
create index on items (box_id);
create index on items (parent_id);
create index on items (warranty_end);
create index on bills (item_id);

-- ---------- Security rules ----------

create or replace function is_member(h uuid) returns boolean
language sql security definer set search_path = public as $$
  select exists (select 1 from members where household_id = h and user_id = auth.uid());
$$;

create or replace function is_owner(h uuid) returns boolean
language sql security definer set search_path = public as $$
  select exists (select 1 from members where household_id = h and user_id = auth.uid() and role = 'owner');
$$;

alter table households enable row level security;
alter table members enable row level security;
alter table spaces enable row level security;
alter table boxes enable row level security;
alter table categories enable row level security;
alter table items enable row level security;
alter table bills enable row level security;
alter table push_subscriptions enable row level security;

-- Households and members are created by the app's server code.
create policy hh_select on households for select using (is_member(id));
create policy hh_update on households for update using (is_owner(id));
create policy hh_delete on households for delete using (is_owner(id));

create policy mem_select on members for select using (is_member(household_id) or user_id = auth.uid());
create policy mem_insert on members for insert with check (is_owner(household_id));
create policy mem_delete on members for delete using (is_owner(household_id) and role <> 'owner');

-- Everyone in a household can read and add. Only the owner edits or deletes.
create policy sp_select on spaces for select using (is_member(household_id));
create policy sp_insert on spaces for insert with check (is_member(household_id));
create policy sp_update on spaces for update using (is_owner(household_id));
create policy sp_delete on spaces for delete using (is_owner(household_id));

create policy bx_select on boxes for select using (is_member(household_id));
create policy bx_insert on boxes for insert with check (is_member(household_id));
create policy bx_update on boxes for update using (is_owner(household_id));
create policy bx_delete on boxes for delete using (is_owner(household_id));

create policy cat_select on categories for select using (is_member(household_id));
create policy cat_insert on categories for insert with check (is_member(household_id));
create policy cat_update on categories for update using (is_owner(household_id));
create policy cat_delete on categories for delete using (is_owner(household_id));

create policy it_select on items for select using (is_member(household_id));
create policy it_insert on items for insert with check (is_member(household_id));
create policy it_update on items for update using (is_owner(household_id));
create policy it_delete on items for delete using (is_owner(household_id));

create policy bl_select on bills for select using (is_member(household_id));
create policy bl_insert on bills for insert with check (is_member(household_id));
create policy bl_update on bills for update using (is_owner(household_id));
create policy bl_delete on bills for delete using (is_owner(household_id));

create policy ps_all on push_subscriptions for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- Photo storage rules ----------
-- Photos are saved under a folder named after the household id.

create policy photos_read on storage.objects for select
  using (bucket_id = 'photos' and is_member(((storage.foldername(name))[1])::uuid));

create policy photos_add on storage.objects for insert
  with check (bucket_id = 'photos' and is_member(((storage.foldername(name))[1])::uuid));

create policy photos_remove on storage.objects for delete
  using (bucket_id = 'photos' and is_owner(((storage.foldername(name))[1])::uuid));

-- ---------- Added later: own API key and access requests ----------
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

-- ---------- Added later: the family wardrobe ----------
-- The people the wardrobe is organised by. They do not need a login.
-- To let someone see their own clothes, link them to one of the house's accounts (user_id).
create table if not exists people (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  name text not null,
  kind text not null default 'adult' check (kind in ('adult','child')),
  user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table people enable row level security;

drop policy if exists people_select on people;
drop policy if exists people_insert on people;
drop policy if exists people_update on people;
drop policy if exists people_delete on people;
create policy people_select on people for select using (is_member(household_id));
create policy people_insert on people for insert with check (is_owner(household_id));
create policy people_update on people for update using (is_owner(household_id));
create policy people_delete on people for delete using (is_owner(household_id));

-- Privacy. A clothing item is an ordinary item whose specs contain a "wardrobe" entry
-- with the id of the person it belongs to.
--   Owners see and change everything.
--   Other accounts only see, change and delete the clothes of the person linked to their own login.
--   Every other kind of item works as before.
drop policy if exists it_select on items;
create policy it_select on items for select using (
  is_member(household_id)
  and (
    (specs -> 'wardrobe') is null
    or is_owner(household_id)
    or exists (
      select 1 from people p
      where p.id::text = (items.specs -> 'wardrobe' ->> 'owner_id') and p.user_id = auth.uid()
    )
  )
);

drop policy if exists it_update on items;
create policy it_update on items for update using (
  is_owner(household_id)
  or (
    (specs -> 'wardrobe') is not null
    and exists (
      select 1 from people p
      where p.id::text = (items.specs -> 'wardrobe' ->> 'owner_id') and p.user_id = auth.uid()
    )
  )
);

drop policy if exists it_delete on items;
create policy it_delete on items for delete using (
  is_owner(household_id)
  or (
    (specs -> 'wardrobe') is not null
    and exists (
      select 1 from people p
      where p.id::text = (items.specs -> 'wardrobe' ->> 'owner_id') and p.user_id = auth.uid()
    )
  )
);
