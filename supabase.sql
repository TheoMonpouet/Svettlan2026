create table if not exists public.rows (
    id uuid primary key default gen_random_uuid(),
    "Name" text not null,
    text text,
    datetimeinsert timestamptz not null default now(),
    "IsDone" boolean not null default false,
    datetimemarkedasdone timestamptz
);

alter table public.rows drop column if exists userid;
alter table public.rows add column if not exists "IsDone" boolean;
alter table public.rows
alter column "IsDone" type boolean
using (
    case
        when "IsDone" is null then false
        when "IsDone"::text in ('0', 'false', 'f') then false
        else true
    end
);
update public.rows set "IsDone" = false where "IsDone" is null;
alter table public.rows alter column "IsDone" set default false;
alter table public.rows alter column "IsDone" set not null;
alter table public.rows add column if not exists datetimemarkedasdone timestamptz;

alter table public.rows enable row level security;

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.rows to anon, authenticated;

drop policy if exists "Public can read rows" on public.rows;
create policy "Public can read rows"
on public.rows
for select
to anon, authenticated
using (true);

drop policy if exists "Public can insert rows" on public.rows;
create policy "Public can insert rows"
on public.rows
for insert
to anon, authenticated
with check (true);

do $$
begin
    if not exists (
        select 1
        from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = 'rows'
    ) then
        alter publication supabase_realtime add table public.rows;
    end;
end $$;

drop policy if exists "Public can delete rows" on public.rows;
create policy "Public can delete rows"
on public.rows
for delete
to anon, authenticated
using (true);

drop policy if exists "Public can update rows" on public.rows;
create policy "Public can update rows"
on public.rows
for update
to anon, authenticated
using (true)
with check (true);
