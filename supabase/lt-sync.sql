-- Lower Thirds Engine: cloud sync for the preset library.
--
-- Run this once in a Supabase project's SQL editor. It adds three lt_ tables and eight lt_
-- functions and changes nothing else in the project: no logins, no other table, no setting,
-- no migration history. Safe to run again: it only creates what is missing and replaces its
-- own functions.
--
-- Access is by SYNC CODE, not by login. Make a library and its setup code with
--
--   select public.lt_library_key('Lower thirds', 'https://<ref>.supabase.co', '<publishable key>');
--
-- and paste the "lt-sync:..." it returns into Cloud sync on each PC (or into one PC, then use
-- its "Copy setup code"). Run it again with the same name to replace the code: every PC then
-- needs the new one, and the looks are kept.
--
--   lt_library          one row per library: the folders + saved looks (images replaced by
--                       references) and the ProPresenter label list. `rev` goes up by exactly
--                       one per write, and every write names the rev it was based on, so two
--                       PCs can never silently overwrite each other.
--   lt_media            the embedded images (base64 data: URIs), stored once each under
--                       their content hash. Written once, never changed.
--   lt_library_history  the last 40 versions of each library, so a bad sync can be undone:
--                         update public.lt_library
--                            set data = (select data from public.lt_library_history where id = <id>),
--                                rev = rev + 1
--                          where name = 'Lower thirds';
--
-- The tables have row-level security on, no policies and no grants: the REST API cannot read
-- or write them at all. The console only calls the lt_sync_* / lt_media_* functions, which
-- take the sync code and touch that one library. Only a SHA-256 of a code is stored.

create table if not exists public.lt_library (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique check (char_length(name) between 1 and 80),
  code_hash  text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  data       jsonb,
  rev        bigint not null default 0 check (rev >= 0),
  updated_at timestamptz not null default now(),
  updated_by text check (updated_by is null or char_length(updated_by) <= 80)
);
comment on table public.lt_library is
  'Lower Thirds Engine preset library (one row per library). Reached only through the lt_sync_* functions, by sync code. Previous versions: lt_library_history.';

create table if not exists public.lt_library_history (
  id          bigint generated always as identity primary key,
  library_id  uuid not null references public.lt_library(id) on delete cascade,
  rev         bigint not null,
  data        jsonb not null,
  updated_by  text,
  updated_at  timestamptz,
  archived_at timestamptz not null default now()
);
create index if not exists lt_library_history_library_idx on public.lt_library_history (library_id, id desc);
comment on table public.lt_library_history is
  'Lower Thirds Engine: the last 40 versions of each lt_library row, written by lt_sync_put.';

create table if not exists public.lt_media (
  library_id uuid not null references public.lt_library(id) on delete cascade,
  hash       text not null check (hash ~ '^[0-9a-f]{16,64}$'),
  data       text not null check (left(data, 5) = 'data:'),
  created_at timestamptz not null default now(),
  primary key (library_id, hash)
);
comment on table public.lt_media is
  'Lower Thirds Engine: embedded images of saved looks, one row per distinct image (content hash). Immutable.';

alter table public.lt_library         enable row level security;
alter table public.lt_library_history enable row level security;
alter table public.lt_media           enable row level security;
revoke all on public.lt_library, public.lt_library_history, public.lt_media from anon, authenticated;

-- sync code -> library id, or "unknown sync code". Internal: not callable from the API.
create or replace function public.lt_library_for(p_code text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v uuid;
begin
  if p_code is not null and p_code ~ '^lt_[0-9a-f]{64}$' then
    select l.id into v from public.lt_library l
     where l.code_hash = encode(sha256(convert_to(p_code, 'UTF8')), 'hex');
  end if;
  if v is null then
    raise exception 'lt_sync: unknown sync code' using errcode = '28000';
  end if;
  return v;
end
$$;

-- what the console polls every 15 s: the revision, and who wrote it
create or replace function public.lt_sync_head(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v uuid := public.lt_library_for(p_code); r record;
begin
  select l.id, l.name, l.rev, l.updated_by into r from public.lt_library l where l.id = v;
  return jsonb_build_object('id', r.id, 'name', r.name, 'rev', r.rev, 'by', coalesce(r.updated_by, ''));
end
$$;

create or replace function public.lt_sync_get(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v uuid := public.lt_library_for(p_code); r record;
begin
  select l.rev, l.updated_by, l.data into r from public.lt_library l where l.id = v;
  return jsonb_build_object('rev', r.rev, 'by', coalesce(r.updated_by, ''), 'data', r.data);
end
$$;

-- compare-and-set: writes only if the library is still at p_rev, then it is at p_rev + 1.
-- {"ok": false} means another PC wrote first: pull, merge, try again.
create or replace function public.lt_sync_put(p_code text, p_rev bigint, p_data jsonb, p_by text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v uuid := public.lt_library_for(p_code); cur record;
begin
  if p_data is null or jsonb_typeof(p_data) <> 'object' or jsonb_typeof(p_data -> 'folders') is distinct from 'array' then
    raise exception 'lt_sync: that is not a preset library' using errcode = '22023';
  end if;
  if octet_length(p_data::text) > 8000000 then
    raise exception 'lt_sync: the library is too big to sync' using errcode = '54000';
  end if;
  select l.rev, l.data, l.updated_by, l.updated_at into cur from public.lt_library l where l.id = v for update;
  if cur.rev is distinct from p_rev then
    return jsonb_build_object('ok', false, 'rev', cur.rev);
  end if;
  if cur.data is not null then
    insert into public.lt_library_history (library_id, rev, data, updated_by, updated_at)
    values (v, cur.rev, cur.data, cur.updated_by, cur.updated_at);
    delete from public.lt_library_history h
     where h.library_id = v
       and h.id < (select min(k.id) from (select x.id from public.lt_library_history x
                                           where x.library_id = v
                                           order by x.id desc limit 40) k);
  end if;
  update public.lt_library
     set data = p_data, rev = cur.rev + 1, updated_at = now(), updated_by = left(coalesce(p_by, ''), 80)
   where id = v;
  return jsonb_build_object('ok', true, 'rev', cur.rev + 1);
end
$$;

-- which of these images the library already has
create or replace function public.lt_media_have(p_code text, p_hashes text[])
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v uuid := public.lt_library_for(p_code);
begin
  return coalesce((select jsonb_agg(m.hash) from public.lt_media m
                    where m.library_id = v and m.hash = any (p_hashes[1:200])), '[]'::jsonb);
end
$$;

create or replace function public.lt_media_get(p_code text, p_hashes text[])
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v uuid := public.lt_library_for(p_code);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('hash', m.hash, 'data', m.data)) from public.lt_media m
                    where m.library_id = v and m.hash = any (p_hashes[1:12])), '[]'::jsonb);
end
$$;

create or replace function public.lt_media_put(p_code text, p_hash text, p_data text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v uuid := public.lt_library_for(p_code);
begin
  if p_hash is null or p_hash !~ '^[0-9a-f]{16,64}$' or p_data is null or left(p_data, 5) <> 'data:' then
    raise exception 'lt_sync: that is not an image' using errcode = '22023';
  end if;
  if octet_length(p_data) > 30000000 then
    raise exception 'lt_sync: that image is too big to sync' using errcode = '54000';
  end if;
  if (select count(*) from public.lt_media m where m.library_id = v) >= 5000 then
    raise exception 'lt_sync: this library already holds 5000 images' using errcode = '54000';
  end if;
  insert into public.lt_media (library_id, hash, data) values (v, p_hash, p_data)
  on conflict (library_id, hash) do nothing;
  return jsonb_build_object('ok', true);
end
$$;

-- Admin only (SQL editor): make a library, or give an existing one a new code. Returns the
-- setup code for the console when the project address and publishable key are given, the
-- bare sync code otherwise.
create or replace function public.lt_library_key(p_name text default 'Lower thirds', p_url text default null, p_key text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  c text := 'lt_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  insert into public.lt_library (name, code_hash)
  values (p_name, encode(sha256(convert_to(c, 'UTF8')), 'hex'))
  on conflict (name) do update set code_hash = excluded.code_hash;
  if p_url is null or p_key is null then
    return c;
  end if;
  return 'lt-sync:' || replace(encode(convert_to(
    jsonb_build_object('u', rtrim(p_url, '/'), 'k', p_key, 'c', c)::text, 'UTF8'), 'base64'), E'\n', '');
end
$$;

revoke all on function public.lt_library_for(text)                    from public, anon, authenticated;
revoke all on function public.lt_library_key(text, text, text)        from public, anon, authenticated;
revoke all on function public.lt_sync_head(text)                      from public;
revoke all on function public.lt_sync_get(text)                      from public;
revoke all on function public.lt_sync_put(text, bigint, jsonb, text)  from public;
revoke all on function public.lt_media_have(text, text[])             from public;
revoke all on function public.lt_media_get(text, text[])              from public;
revoke all on function public.lt_media_put(text, text, text)          from public;
grant execute on function public.lt_sync_head(text)                     to anon, authenticated;
grant execute on function public.lt_sync_get(text)                      to anon, authenticated;
grant execute on function public.lt_sync_put(text, bigint, jsonb, text) to anon, authenticated;
grant execute on function public.lt_media_have(text, text[])            to anon, authenticated;
grant execute on function public.lt_media_get(text, text[])             to anon, authenticated;
grant execute on function public.lt_media_put(text, text, text)         to anon, authenticated;

revoke all on sequence public.lt_library_history_id_seq from anon, authenticated;

-- Why these are callable with the public key, for whoever reads the security advisor next:
comment on function public.lt_sync_head(text) is
  'Lower Thirds Engine cloud sync. Executable by anon ON PURPOSE: it needs a library''s sync code and reaches only that library. Do not revoke: the consoles call it.';
comment on function public.lt_sync_get(text) is
  'Lower Thirds Engine cloud sync. Executable by anon ON PURPOSE: it needs a library''s sync code and reaches only that library. Do not revoke: the consoles call it.';
comment on function public.lt_sync_put(text, bigint, jsonb, text) is
  'Lower Thirds Engine cloud sync. Executable by anon ON PURPOSE: it needs a library''s sync code and reaches only that library. Do not revoke: the consoles call it.';
comment on function public.lt_media_have(text, text[]) is
  'Lower Thirds Engine cloud sync. Executable by anon ON PURPOSE: it needs a library''s sync code and reaches only that library. Do not revoke: the consoles call it.';
comment on function public.lt_media_get(text, text[]) is
  'Lower Thirds Engine cloud sync. Executable by anon ON PURPOSE: it needs a library''s sync code and reaches only that library. Do not revoke: the consoles call it.';
comment on function public.lt_media_put(text, text, text) is
  'Lower Thirds Engine cloud sync. Executable by anon ON PURPOSE: it needs a library''s sync code and reaches only that library. Do not revoke: the consoles call it.';
comment on function public.lt_library_for(text) is
  'Lower Thirds Engine cloud sync: sync code -> library. Internal, not callable from the API.';
comment on function public.lt_library_key(text, text, text) is
  'Lower Thirds Engine: admin-only (SQL editor). Makes a preset library, or replaces its sync code, and returns its setup code.';
