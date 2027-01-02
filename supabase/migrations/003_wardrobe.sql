-- Run this once in the Supabase SQL Editor to switch on the wardrobe.
-- New installs already get it from schema.sql.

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
