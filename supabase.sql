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

create table if not exists public."PresentPeople" (
    username text primary key,
    present boolean not null default false
);

insert into public."PresentPeople" (username, present)
values
    ('Théo', true),
    ('Ralle', true),
    ('Joel', true),
    ('Dennis', true),
    ('Andreas', true),
    ('Edvin', true)
on conflict (username) do nothing;

alter table public."PresentPeople" enable row level security;
grant select, insert, update, delete on table public."PresentPeople" to anon, authenticated;

drop policy if exists "Public can read present people" on public."PresentPeople";
create policy "Public can read present people"
on public."PresentPeople"
for select
to anon, authenticated
using (true);

drop policy if exists "Public can insert present people" on public."PresentPeople";
create policy "Public can insert present people"
on public."PresentPeople"
for insert
to anon, authenticated
with check (true);

drop policy if exists "Public can update present people" on public."PresentPeople";
create policy "Public can update present people"
on public."PresentPeople"
for update
to anon, authenticated
using (true)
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
    end if;
end $$;

notify pgrst, 'reload schema';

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

create table if not exists public."ReceiptRows" (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    amount numeric(12, 2) not null,
    "Username" text,
    "PaidBy" text,
    is_manual boolean not null default false,
    is_paid boolean not null default false,
    is_shared boolean not null default false,
    created_at timestamptz not null default now()
);

alter table public."ReceiptRows"
alter column "Username" drop not null;
alter table public."ReceiptRows"
add column if not exists "PaidBy" text;
alter table public."ReceiptRows"
add column if not exists is_manual boolean;
update public."ReceiptRows" set is_manual = false where is_manual is null;
alter table public."ReceiptRows" alter column is_manual set default false;
alter table public."ReceiptRows" alter column is_manual set not null;
alter table public."ReceiptRows"
add column if not exists is_paid boolean;
update public."ReceiptRows" set is_paid = false where is_paid is null;
alter table public."ReceiptRows" alter column is_paid set default false;
alter table public."ReceiptRows" alter column is_paid set not null;
alter table public."ReceiptRows"
add column if not exists is_shared boolean;
update public."ReceiptRows" set is_shared = false where is_shared is null;
alter table public."ReceiptRows" alter column is_shared set default false;
alter table public."ReceiptRows" alter column is_shared set not null;
alter table public."ReceiptRows"
add column if not exists created_at timestamptz;
update public."ReceiptRows" set created_at = now() where created_at is null;
alter table public."ReceiptRows" alter column created_at set default now();
alter table public."ReceiptRows" alter column created_at set not null;

alter table public."ReceiptRows" enable row level security;
grant select, insert, update, delete on table public."ReceiptRows" to anon, authenticated;

drop policy if exists "Public can read receipt rows" on public."ReceiptRows";
create policy "Public can read receipt rows"
on public."ReceiptRows"
for select
to anon, authenticated
using (true);

drop policy if exists "Public can insert receipt rows" on public."ReceiptRows";
create policy "Public can insert receipt rows"
on public."ReceiptRows"
for insert
to anon, authenticated
with check (true);

drop policy if exists "Public can update receipt rows" on public."ReceiptRows";
create policy "Public can update receipt rows"
on public."ReceiptRows"
for update
to anon, authenticated
using (true)
with check (true);

drop policy if exists "Public can delete receipt rows" on public."ReceiptRows";
create policy "Public can delete receipt rows"
on public."ReceiptRows"
for delete
to anon, authenticated
using (true);

do $$
begin
    if not exists (
        select 1
        from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = 'ReceiptRows'
    ) then
        alter publication supabase_realtime add table public."ReceiptRows";
    end if;
end $$;
