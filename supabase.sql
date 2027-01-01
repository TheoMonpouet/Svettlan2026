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

create table if not exists public.articles (
    id uuid primary key default gen_random_uuid(),
    title text not null,
    content text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

alter table public.articles drop column if exists slug;
alter table public.articles drop column if exists category;
alter table public.articles drop column if exists image_url;
alter table public.articles enable row level security;
grant select, insert, update, delete on table public.articles to anon, authenticated;

drop policy if exists "Public can read articles" on public.articles;
create policy "Public can read articles"
on public.articles
for select
to anon, authenticated
using (true);

drop policy if exists "Public can insert articles" on public.articles;
create policy "Public can insert articles"
on public.articles
for insert
to anon, authenticated
with check (true);

drop policy if exists "Public can update articles" on public.articles;
create policy "Public can update articles"
on public.articles
for update
to anon, authenticated
using (true)
with check (true);

drop policy if exists "Public can delete articles" on public.articles;
create policy "Public can delete articles"
on public.articles
for delete
to anon, authenticated
using (true);

create table if not exists public.article_images (
    id uuid primary key default gen_random_uuid(),
    article_id uuid not null references public.articles(id) on delete cascade,
    key text not null,
    image_url text not null,
    position integer not null default 0,
    created_at timestamptz not null default now()
);

alter table public.article_images add column if not exists key text;
update public.article_images
set key = 'legacy-' || id::text
where key is null or btrim(key) = '';
alter table public.article_images alter column key set not null;

create unique index if not exists article_images_article_id_key_idx
on public.article_images (article_id, key);

create index if not exists article_images_article_id_position_idx
on public.article_images (article_id, position);

alter table public.article_images enable row level security;
grant select, insert, delete on table public.article_images to anon, authenticated;

drop policy if exists "Public can read article images" on public.article_images;
create policy "Public can read article images"
on public.article_images
for select
to anon, authenticated
using (true);

drop policy if exists "Public can insert article images" on public.article_images;
create policy "Public can insert article images"
on public.article_images
for insert
to anon, authenticated
with check (true);

drop policy if exists "Public can delete article images" on public.article_images;
create policy "Public can delete article images"
on public.article_images
for delete
to anon, authenticated
using (true);

create or replace function public.set_articles_updated_at()
returns trigger
language plpgsql
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

drop trigger if exists set_articles_updated_at on public.articles;
create trigger set_articles_updated_at
before update on public.articles
for each row
execute function public.set_articles_updated_at();

notify pgrst, 'reload schema';

insert into storage.buckets (id, name, public)
values ('articles', 'articles', true)
on conflict (id) do update set public = true;

drop policy if exists "Public can read article images" on storage.objects;
create policy "Public can read article images"
on storage.objects
for select
to anon, authenticated
using (bucket_id = 'articles');

drop policy if exists "Public can upload article images" on storage.objects;
create policy "Public can upload article images"
on storage.objects
for insert
to anon, authenticated
with check (bucket_id = 'articles');

drop policy if exists "Public can delete article images" on storage.objects;
create policy "Public can delete article images"
on storage.objects
for delete
to anon, authenticated
using (bucket_id = 'articles');
