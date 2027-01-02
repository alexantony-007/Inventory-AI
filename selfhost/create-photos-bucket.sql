-- Creates the private "photos" storage folder. Safe to run more than once.
insert into storage.buckets (id, name, public)
values ('photos', 'photos', false)
on conflict (id) do nothing;
