-- Private bucket; uploads and removals are handled by the backend service-role client.
insert into storage.buckets (id, name, public)
values ('campus-documents', 'campus-documents', false)
on conflict (id) do nothing;
