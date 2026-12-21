-- Lower Thirds Engine: cloud sync for the preset library.
--
-- Run this once in a Supabase project's SQL editor. It adds six lt_ tables, twenty-six lt_
-- functions, two lt- Storage buckets and two lt_ Storage policies (for the Media bin's files,
-- the computer tabs and the person codes, see the end), and changes nothing else in the project: no logins, no
-- other table, bucket or policy, no setting, no migration history. Safe to run again: it only
-- creates what is missing and replaces its own functions and policies.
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
--
-- Two kinds of code open a library: its own sync code ("lt_" + 64 hex, the OWNER's), and the
-- person codes the owner makes in the console ("lp_" + 8 letters and digits, one per person,
-- in lt_person, see the end). A person code reaches the same library but only its own
-- computers, can't make or see other person codes, and stops working when the owner turns it
-- off.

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

-- code -> library id, or null (unknown, or a person code that was turned off). Never raises:
-- the Storage policies call it for every file they look at. Internal: not callable from the API.
create or replace function public.lt_code_lib(p_code text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v uuid;
begin
  if p_code is null then
    return null;
  elsif p_code ~ '^lt_[0-9a-f]{64}$' then
    select l.id into v from public.lt_library l
     where l.code_hash = encode(sha256(convert_to(p_code, 'UTF8')), 'hex');
  elsif p_code ~ '^lp_[0-9A-HJKMNP-TV-Z]{8}$' then
    select p.library_id into v from public.lt_person p
     where p.code_hash = encode(sha256(convert_to(p_code, 'UTF8')), 'hex') and p.off_at is null;
  end if;
  return v;
end
$$;

-- code -> the library, and the person when it is a person code (null for the owner's code).
-- Raises "unknown sync code", or "this code was turned off". Internal: not callable from the API.
create or replace function public.lt_who(p_code text, out lib uuid, out person text, out person_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare off timestamptz;
begin
  if p_code is not null and p_code ~ '^lt_[0-9a-f]{64}$' then
    select l.id into lib from public.lt_library l
     where l.code_hash = encode(sha256(convert_to(p_code, 'UTF8')), 'hex');
  elsif p_code is not null and p_code ~ '^lp_[0-9A-HJKMNP-TV-Z]{8}$' then
    select p.library_id, p.id, p.name, p.off_at into lib, person, person_name, off from public.lt_person p
     where p.code_hash = encode(sha256(convert_to(p_code, 'UTF8')), 'hex');
    if lib is not null and off is not null then
      raise exception 'lt_sync: this code was turned off' using errcode = '28000';
    end if;
  end if;
  if lib is null then
    raise exception 'lt_sync: unknown sync code' using errcode = '28000';
  end if;
end
$$;

-- code -> library id, or "unknown sync code". Internal: not callable from the API.
create or replace function public.lt_library_for(p_code text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return (select w.lib from public.lt_who(p_code) w);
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
declare w record; r record;
begin
  select * into w from public.lt_who(p_code);
  select l.id, l.name, l.rev, l.updated_by into r from public.lt_library l where l.id = w.lib;
  return jsonb_build_object('id', r.id, 'name', r.name, 'rev', r.rev, 'by', coalesce(r.updated_by, ''),
    'owner', w.person is null, 'person', w.person_name);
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
-- bare sync code otherwise. A new code also removes the library's person codes (each one is
-- made from the library's code, so the owner adds the people again).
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
  delete from public.lt_person p using public.lt_library l where l.name = p_name and p.library_id = l.id;
  if p_url is null or p_key is null then
    return c;
  end if;
  return 'lt-sync:' || replace(encode(convert_to(
    jsonb_build_object('u', rtrim(p_url, '/'), 'k', p_key, 'c', c)::text, 'UTF8'), 'base64'), E'\n', '');
end
$$;

revoke all on function public.lt_library_for(text)                    from public, anon, authenticated;
revoke all on function public.lt_code_lib(text)                       from public, anon, authenticated;
revoke all on function public.lt_who(text)                            from public, anon, authenticated;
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
comment on function public.lt_code_lib(text) is
  'Lower Thirds Engine cloud sync: sync or person code -> library, null when unknown or turned off. Internal, not callable from the API.';
comment on function public.lt_who(text) is
  'Lower Thirds Engine cloud sync: sync or person code -> library and person. Internal, not callable from the API.';
comment on function public.lt_library_key(text, text, text) is
  'Lower Thirds Engine: admin-only (SQL editor). Makes a preset library, or replaces its sync code, and returns its setup code.';

-- ---------------------------------------------------------------------------------------
-- Media bin files (the console's Media bin; added in 1.10).
--
-- The bin's list (names, folders, favourites, thumbnails) rides in the library above. The
-- files themselves go to Storage, in two buckets that are only ever lt-:
--
--   lt-media   PRIVATE. One folder per library (its id): <library id>/<sha256>.<ext>, and a
--              file over 32 MB as numbered parts (.p0, .p1, ...). Read and written with the
--              publishable key PLUS the sync code in an "x-lt-code" request header: the two
--              lt_media_bin_* policies below let a request see a library's folder only when
--              that header holds the library's code, so the key alone opens nothing and
--              listing the bucket shows nothing. No update or delete: a file's name is its
--              content, so it is written once.
--   lt-packs   PUBLIC, read-only. The bundled packs' rendered stills and videos
--              (christmas/<sha256>.<ext>), which hold nothing private. Filled by whoever
--              ships a pack; the app only downloads from it.
--
-- These add rows to storage.buckets and two policies to storage.objects, both named lt_ and
-- limited to bucket lt-media: no other bucket and no other policy is touched.

insert into storage.buckets (id, name, public, file_size_limit)
values ('lt-media', 'lt-media', false, 52428800)
on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit)
values ('lt-packs', 'lt-packs', true, 52428800)
on conflict (id) do nothing;

-- Is this object name inside the folder of the library whose code (its own, or a person code
-- that is on) came in the request's x-lt-code header? Used only by the two policies below.
create or replace function public.lt_bin_ok(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare c text; v uuid;
begin
  begin
    c := (nullif(current_setting('request.headers', true), '')::json) ->> 'x-lt-code';
  exception when others then
    return false;
  end;
  v := public.lt_code_lib(c);
  return v is not null
     and p_name ~ ('^' || v::text || '/[0-9a-f]{64}\.[a-z0-9]{2,5}(\.p[0-9]{1,4})?$');
end
$$;

drop policy if exists lt_media_bin_read on storage.objects;
create policy lt_media_bin_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'lt-media' and public.lt_bin_ok(name));
drop policy if exists lt_media_bin_write on storage.objects;
create policy lt_media_bin_write on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'lt-media' and public.lt_bin_ok(name));

-- Which of these files does the cloud already have? Also tells the console its folder.
-- p_names: "<sha256>.<ext>" or, for a file in parts, its last part "<sha256>.<ext>.p<n>".
create or replace function public.lt_bin_have(p_code text, p_names text[])
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v uuid := public.lt_library_for(p_code);
begin
  return jsonb_build_object('folder', v::text, 'have', coalesce((
    select jsonb_agg(substr(o.name, 38)) from storage.objects o
     where o.bucket_id = 'lt-media'
       and o.name in (select v::text || '/' || n from unnest(p_names[1:500]) as n)), '[]'::jsonb));
end
$$;

revoke all on function public.lt_bin_ok(text)            from public;
revoke all on function public.lt_bin_have(text, text[])  from public;
grant execute on function public.lt_bin_ok(text)           to anon, authenticated;
grant execute on function public.lt_bin_have(text, text[]) to anon, authenticated;
comment on function public.lt_bin_ok(text) is
  'Lower Thirds Engine media bin: the storage policies'' check that the x-lt-code header opens this library''s folder. Executable by anon ON PURPOSE (the policies run as the caller).';
comment on function public.lt_bin_have(text, text[]) is
  'Lower Thirds Engine cloud sync. Executable by anon ON PURPOSE: it needs a library''s sync code and reaches only that library. Do not revoke: the consoles call it.';

-- ---------------------------------------------------------------------------------------
-- Computers (the console's computer tabs; added in 1.25).
--
-- Every console with this library's sync code has a row in lt_device: its name, its own
-- Preview and Program (images replaced by lt_media references, as in the library), a few
-- settings and a small status (ProPresenter, OBS, the live slide). A console sees the other
-- computers as tabs: it can open one, edit that computer's Preview, and ask it to Take or
-- Clear. Asking is a row in lt_device_cmd, which that computer runs on its next poll and
-- answers. Nothing here ever reaches an OBS output by itself: only the computer that owns a
-- row puts its Program on air, from its own Take.
--
--   lt_device      one row per computer (library + the console's own random id, "dev").
--                  preview_rev goes up by one per write, and every write names the rev it
--                  was based on (compare-and-set), like the library.
--   lt_device_cmd  Take / Clear / settings asked of a computer by another. Answered within
--                  seconds or never: one older than 45 s is not run, and an hour later it is
--                  deleted.
--
-- No policies and no grants, as above: reached only through the lt_dev_* functions, by sync
-- code, and only within that one library. A person code reaches only the computers signed in
-- with it (lt_device.person, below); the owner's code reaches every computer.

create table if not exists public.lt_device (
  library_id  uuid not null references public.lt_library(id) on delete cascade,
  dev         text not null check (dev ~ '^[a-z0-9]{8,40}$'),
  name        text not null default '' check (char_length(name) <= 40),
  hidden      boolean not null default false,
  preview     jsonb,
  preview_rev bigint not null default 0 check (preview_rev >= 0),
  preview_by  text not null default '' check (char_length(preview_by) <= 40),
  program     jsonb,
  program_rev bigint not null default 0 check (program_rev >= 0),
  settings    jsonb,
  status      jsonb,
  seen_at     timestamptz not null default now(),
  watch_at    timestamptz,
  primary key (library_id, dev)
);
comment on table public.lt_device is
  'Lower Thirds Engine: one row per console computer (its Preview, Program, settings and status). Reached only through the lt_dev_* functions, by sync code.';
-- which person's code the computer last signed in with (null: the owner's; added in 1.27)
alter table public.lt_device add column if not exists person text;

create table if not exists public.lt_device_cmd (
  id          bigint generated always as identity primary key,
  library_id  uuid not null,
  dev         text not null,
  kind        text not null check (kind in ('take', 'clear', 'clearall', 'clearlist', 'settings')),
  arg         jsonb,
  by_dev      text not null check (char_length(by_dev) <= 40),
  created_at  timestamptz not null default now(),
  done_at     timestamptz,
  result      jsonb,
  foreign key (library_id, dev) references public.lt_device(library_id, dev) on delete cascade
);
create index if not exists lt_device_cmd_dev_idx on public.lt_device_cmd (library_id, dev, id);
create index if not exists lt_device_cmd_by_idx on public.lt_device_cmd (library_id, by_dev, id);
comment on table public.lt_device_cmd is
  'Lower Thirds Engine: Take / Clear asked of one console computer by another, and its answer. Written by lt_dev_cmd, answered by lt_dev_done.';

alter table public.lt_device     enable row level security;
alter table public.lt_device_cmd enable row level security;
revoke all on public.lt_device, public.lt_device_cmd from anon, authenticated;
revoke all on sequence public.lt_device_cmd_id_seq from anon, authenticated;

-- May this code touch that computer? The owner's (person null): any computer of the library.
-- A person's: only a computer signed in with that person's code. Internal.
create or replace function public.lt_dev_mine(p_lib uuid, p_person text, p_dev text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.lt_device d
                  where d.library_id = p_lib and d.dev = p_dev
                    and (p_person is null or d.person = p_person));
$$;

-- What every console calls every few seconds: "I'm here (with this status), and I have that
-- computer open". Returns the computers of the library, whether someone has this one open,
-- the Take / Clear asked of it, and the answers to what it asked of others.
create or replace function public.lt_dev_poll(p_code text, p_dev text, p_name text, p_status jsonb, p_watch text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v uuid; pid text; me record; was boolean;
begin
  select w.lib, w.person into v, pid from public.lt_who(p_code) w;
  if p_dev is null or p_dev !~ '^[a-z0-9]{8,40}$' then
    raise exception 'lt_sync: that is not a computer id' using errcode = '22023';
  end if;
  if p_status is not null and octet_length(p_status::text) > 8000 then
    p_status := null;
  end if;
  was := exists (select 1 from public.lt_device d where d.library_id = v and d.dev = p_dev);
  if not was and (select count(*) from public.lt_device d where d.library_id = v) >= 24 then
    raise exception 'lt_sync: this library already has 24 computers' using errcode = '54000';
  end if;
  -- a computer belongs to the code it last signed in with (null: the owner's)
  insert into public.lt_device as d (library_id, dev, name, status, seen_at, person)
  values (v, p_dev, left(coalesce(nullif(trim(p_name), ''), 'Computer'), 40), p_status, now(), pid)
  on conflict (library_id, dev) do update
     set name = coalesce(nullif(left(trim(p_name), 40), ''), d.name),
         status = coalesce(excluded.status, d.status),
         seen_at = now(),
         person = excluded.person;
  if pid is not null then
    update public.lt_person p set seen_at = now() where p.library_id = v and p.id = pid;
  end if;
  if p_watch is not null and p_watch <> p_dev and public.lt_dev_mine(v, pid, p_watch) then
    update public.lt_device d set watch_at = now() where d.library_id = v and d.dev = p_watch;
  end if;
  select d.preview_rev, d.preview_by, d.program_rev, d.watch_at into me
    from public.lt_device d where d.library_id = v and d.dev = p_dev;
  return jsonb_build_object(
    'me', jsonb_build_object('preview_rev', me.preview_rev, 'preview_by', me.preview_by,
                             'program_rev', me.program_rev, 'new', not was,
                             'watched', coalesce(me.watch_at > now() - interval '20 seconds', false)),
    'devices', coalesce((select jsonb_agg(jsonb_build_object(
        'dev', d.dev, 'name', d.name, 'hidden', d.hidden,
        'seen', floor(extract(epoch from now() - d.seen_at)),
        'preview_rev', d.preview_rev, 'program_rev', d.program_rev, 'status', d.status) order by d.name, d.dev)
      from public.lt_device d where d.library_id = v and (pid is null or d.person = pid)), '[]'::jsonb),
    'cmds', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'kind', c.kind, 'arg', c.arg, 'by', c.by_dev) order by c.id)
      from public.lt_device_cmd c
     where c.library_id = v and c.dev = p_dev and c.done_at is null
       and c.created_at > now() - interval '45 seconds'), '[]'::jsonb),
    'sent', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'dev', c.dev, 'kind', c.kind,
        'done', c.done_at is not null, 'result', c.result) order by c.id)
      from public.lt_device_cmd c
     where c.library_id = v and c.by_dev = p_dev and c.created_at > now() - interval '2 minutes'), '[]'::jsonb));
end
$$;

-- One computer's Preview, Program, settings and status.
create or replace function public.lt_dev_get(p_code text, p_dev text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v uuid; pid text; r record;
begin
  select w.lib, w.person into v, pid from public.lt_who(p_code) w;
  if not public.lt_dev_mine(v, pid, p_dev) then
    raise exception 'lt_sync: no such computer' using errcode = 'P0002';
  end if;
  select d.dev, d.name, d.preview, d.preview_rev, d.preview_by, d.program, d.program_rev, d.settings, d.status,
         floor(extract(epoch from now() - d.seen_at)) as seen
    into r from public.lt_device d where d.library_id = v and d.dev = p_dev;
  if r.dev is null then
    raise exception 'lt_sync: no such computer' using errcode = 'P0002';
  end if;
  return jsonb_build_object('dev', r.dev, 'name', r.name, 'preview', r.preview, 'preview_rev', r.preview_rev,
    'preview_by', r.preview_by, 'program', r.program, 'program_rev', r.program_rev,
    'settings', r.settings, 'status', r.status, 'seen', r.seen);
end
$$;

-- Write a computer's Preview: its own console, or another one editing it. ok=false: it moved
-- on since p_rev (pull, merge, try again).
create or replace function public.lt_dev_put(p_code text, p_dev text, p_rev bigint, p_preview jsonb, p_by text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v uuid; pid text; cur bigint;
begin
  select w.lib, w.person into v, pid from public.lt_who(p_code) w;
  if not public.lt_dev_mine(v, pid, p_dev) then
    raise exception 'lt_sync: no such computer' using errcode = 'P0002';
  end if;
  if p_preview is null or jsonb_typeof(p_preview) <> 'object' or jsonb_typeof(p_preview -> 'elements') is distinct from 'array' then
    raise exception 'lt_sync: that is not a Preview' using errcode = '22023';
  end if;
  if octet_length(p_preview::text) > 6000000 then
    raise exception 'lt_sync: that Preview is too big to send' using errcode = '54000';
  end if;
  select d.preview_rev into cur from public.lt_device d where d.library_id = v and d.dev = p_dev for update;
  if cur is null then
    raise exception 'lt_sync: no such computer' using errcode = 'P0002';
  end if;
  if cur is distinct from p_rev then
    return jsonb_build_object('ok', false, 'rev', cur);
  end if;
  update public.lt_device d
     set preview = p_preview, preview_rev = cur + 1, preview_by = left(coalesce(p_by, ''), 40)
   where d.library_id = v and d.dev = p_dev;
  return jsonb_build_object('ok', true, 'rev', cur + 1);
end
$$;

-- A console's own Program (after a Take) and settings. Either may be null: left as it is.
create or replace function public.lt_dev_state(p_code text, p_dev text, p_program jsonb, p_settings jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v uuid; pid text; r bigint;
begin
  select w.lib, w.person into v, pid from public.lt_who(p_code) w;
  if not public.lt_dev_mine(v, pid, p_dev) then
    raise exception 'lt_sync: no such computer' using errcode = 'P0002';
  end if;
  if (p_program is not null and octet_length(p_program::text) > 6000000)
     or (p_settings is not null and octet_length(p_settings::text) > 64000) then
    raise exception 'lt_sync: that is too big to send' using errcode = '54000';
  end if;
  update public.lt_device d
     set program = coalesce(p_program, d.program),
         program_rev = d.program_rev + case when p_program is not null and p_program is distinct from d.program then 1 else 0 end,
         settings = coalesce(p_settings, d.settings)
   where d.library_id = v and d.dev = p_dev
  returning d.program_rev into r;
  if r is null then
    raise exception 'lt_sync: no such computer' using errcode = 'P0002';
  end if;
  return jsonb_build_object('ok', true, 'program_rev', r);
end
$$;

-- Ask a computer to Take, Clear or take on settings. Returns the request's id.
create or replace function public.lt_dev_cmd(p_code text, p_dev text, p_kind text, p_arg jsonb, p_by text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v uuid; pid text; i bigint;
begin
  select w.lib, w.person into v, pid from public.lt_who(p_code) w;
  if not public.lt_dev_mine(v, pid, p_dev) then
    raise exception 'lt_sync: no such computer' using errcode = 'P0002';
  end if;

  if p_arg is not null and octet_length(p_arg::text) > 64000 then
    raise exception 'lt_sync: that is too big to send' using errcode = '54000';
  end if;
  delete from public.lt_device_cmd c where c.library_id = v and c.created_at < now() - interval '1 hour';
  if (select count(*) from public.lt_device_cmd c where c.library_id = v and c.dev = p_dev and c.done_at is null) >= 50 then
    raise exception 'lt_sync: that computer has 50 requests waiting' using errcode = '54000';
  end if;
  insert into public.lt_device_cmd (library_id, dev, kind, arg, by_dev)
  values (v, p_dev, p_kind, p_arg, left(coalesce(p_by, ''), 40))
  returning id into i;
  return jsonb_build_object('ok', true, 'id', i);
end
$$;

-- The computer that ran a request answers it.
create or replace function public.lt_dev_done(p_code text, p_dev text, p_id bigint, p_result jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v uuid; pid text;
begin
  select w.lib, w.person into v, pid from public.lt_who(p_code) w;
  if not public.lt_dev_mine(v, pid, p_dev) then
    raise exception 'lt_sync: no such computer' using errcode = 'P0002';
  end if;
  update public.lt_device_cmd c
     set done_at = now(), result = case when p_result is null or octet_length(p_result::text) > 8000 then '{}'::jsonb else p_result end
   where c.library_id = v and c.dev = p_dev and c.id = p_id and c.done_at is null;
  return jsonb_build_object('ok', true);
end
$$;

-- Rename a computer, or hide it from the tabs (an old PC). Null leaves that one as it is.
create or replace function public.lt_dev_set(p_code text, p_dev text, p_name text, p_hidden boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v uuid; pid text;
begin
  select w.lib, w.person into v, pid from public.lt_who(p_code) w;
  if not public.lt_dev_mine(v, pid, p_dev) then
    raise exception 'lt_sync: no such computer' using errcode = 'P0002';
  end if;
  update public.lt_device d
     set name = coalesce(nullif(left(trim(p_name), 40), ''), d.name),
         hidden = coalesce(p_hidden, d.hidden)
   where d.library_id = v and d.dev = p_dev;
  return jsonb_build_object('ok', true);
end
$$;

-- Forget a computer (it comes back by itself if it is still syncing).
create or replace function public.lt_dev_forget(p_code text, p_dev text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v uuid; pid text;
begin
  select w.lib, w.person into v, pid from public.lt_who(p_code) w;
  if not public.lt_dev_mine(v, pid, p_dev) then
    raise exception 'lt_sync: no such computer' using errcode = 'P0002';
  end if;
  delete from public.lt_device d where d.library_id = v and d.dev = p_dev;
  return jsonb_build_object('ok', true);
end
$$;

revoke all on function public.lt_dev_poll(text, text, text, jsonb, text)      from public;
revoke all on function public.lt_dev_get(text, text)                        from public;
revoke all on function public.lt_dev_put(text, text, bigint, jsonb, text)    from public;
revoke all on function public.lt_dev_state(text, text, jsonb, jsonb)         from public;
revoke all on function public.lt_dev_cmd(text, text, text, jsonb, text)      from public;
revoke all on function public.lt_dev_done(text, text, bigint, jsonb)         from public;
revoke all on function public.lt_dev_set(text, text, text, boolean)          from public;
revoke all on function public.lt_dev_forget(text, text)                     from public;
grant execute on function public.lt_dev_poll(text, text, text, jsonb, text)   to anon, authenticated;
grant execute on function public.lt_dev_get(text, text)                     to anon, authenticated;
grant execute on function public.lt_dev_put(text, text, bigint, jsonb, text) to anon, authenticated;
grant execute on function public.lt_dev_state(text, text, jsonb, jsonb)      to anon, authenticated;
grant execute on function public.lt_dev_cmd(text, text, text, jsonb, text)   to anon, authenticated;
grant execute on function public.lt_dev_done(text, text, bigint, jsonb)      to anon, authenticated;
grant execute on function public.lt_dev_set(text, text, text, boolean)       to anon, authenticated;
grant execute on function public.lt_dev_forget(text, text)                  to anon, authenticated;
comment on function public.lt_dev_poll(text, text, text, jsonb, text) is
  'Lower Thirds Engine computer tabs. Executable by anon ON PURPOSE: it needs a library''s sync code and reaches only that library. Do not revoke: the consoles call it.';
comment on function public.lt_dev_get(text, text) is
  'Lower Thirds Engine computer tabs. Executable by anon ON PURPOSE: it needs a library''s sync code and reaches only that library. Do not revoke: the consoles call it.';
comment on function public.lt_dev_put(text, text, bigint, jsonb, text) is
  'Lower Thirds Engine computer tabs. Executable by anon ON PURPOSE: it needs a library''s sync code and reaches only that library. Do not revoke: the consoles call it.';
comment on function public.lt_dev_state(text, text, jsonb, jsonb) is
  'Lower Thirds Engine computer tabs. Executable by anon ON PURPOSE: it needs a library''s sync code and reaches only that library. Do not revoke: the consoles call it.';
comment on function public.lt_dev_cmd(text, text, text, jsonb, text) is
  'Lower Thirds Engine computer tabs. Executable by anon ON PURPOSE: it needs a library''s sync code and reaches only that library. Do not revoke: the consoles call it.';
comment on function public.lt_dev_done(text, text, bigint, jsonb) is
  'Lower Thirds Engine computer tabs. Executable by anon ON PURPOSE: it needs a library''s sync code and reaches only that library. Do not revoke: the consoles call it.';
comment on function public.lt_dev_set(text, text, text, boolean) is
  'Lower Thirds Engine computer tabs. Executable by anon ON PURPOSE: it needs a library''s sync code and reaches only that library. Do not revoke: the consoles call it.';
comment on function public.lt_dev_forget(text, text) is
  'Lower Thirds Engine computer tabs. Executable by anon ON PURPOSE: it needs a library''s sync code and reaches only that library. Do not revoke: the consoles call it.';

-- ---------------------------------------------------------------------------------------
-- People (person codes; added in 1.27).
--
-- The owner (whoever signs in with the library's own sync code) can give other people codes
-- of their own, in the console: Cloud sync -> People. A person code is 16 letters and digits
-- the person types once on each of their computers. Its first half is theirs; its second half
-- is the same for everyone and unlocks the database's address, which the app carries
-- encrypted. Only the first half reaches this database, as "lp_" + those 8 characters, and
-- only its SHA-256 is stored. Both halves are made on the owner's console from the library's
-- own code and the person's id, so only the owner's console can show a person's code again,
-- and nothing here can.
--
-- A person code opens the same saved looks and Media bin as the owner's, and the computer tabs
-- of that person's own computers only. The owner sees every computer. Turned off, a code stops
-- working on every computer at its next call (the console goes back to its sign-in screen);
-- turned on again, it works again. Replacing the library's code (lt_library_key) removes them.
--
--   lt_person   one row per person code: its library, its id, the person's name, the SHA-256
--               of "lp_<first half>", when it was made, turned off and last used.

create table if not exists public.lt_person (
  library_id  uuid not null references public.lt_library(id) on delete cascade,
  id          text not null check (id ~ '^[a-z0-9]{16}$'),
  name        text not null check (char_length(name) between 1 and 40),
  code_hash   text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  created_at  timestamptz not null default now(),
  off_at      timestamptz,
  seen_at     timestamptz,
  primary key (library_id, id)
);
comment on table public.lt_person is
  'Lower Thirds Engine: the person codes the owner gave out (a SHA-256 of each, never the code). Reached only through the lt_people_* functions, with the library''s own sync code.';
alter table public.lt_person enable row level security;
revoke all on public.lt_person from anon, authenticated;

-- The owner's code only: a person code can't see or make other person codes.
create or replace function public.lt_owner_for(p_code text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare w record;
begin
  select * into w from public.lt_who(p_code);
  if w.person is not null then
    raise exception 'lt_sync: only the owner''s code can do that' using errcode = '42501';
  end if;
  return w.lib;
end
$$;

-- Every person code of the library, with the computers signed in with it.
create or replace function public.lt_people_list(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v uuid := public.lt_owner_for(p_code);
begin
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', p.id, 'name', p.name, 'off', p.off_at is not null,
      'made', floor(extract(epoch from now() - p.created_at)),
      'seen', case when p.seen_at is null then null else floor(extract(epoch from now() - p.seen_at)) end,
      'computers', coalesce((select jsonb_agg(d.name order by d.name) from public.lt_device d
                              where d.library_id = v and d.person = p.id), '[]'::jsonb)) order by p.created_at, p.id)
    from public.lt_person p where p.library_id = v), '[]'::jsonb);
end
$$;

-- Add a person: the owner's console sends the id it made and the SHA-256 of the code it made.
create or replace function public.lt_people_add(p_code text, p_id text, p_name text, p_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v uuid := public.lt_owner_for(p_code);
begin
  if p_id is null or p_id !~ '^[a-z0-9]{16}$' or p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'lt_sync: that is not a person code' using errcode = '22023';
  end if;
  if nullif(trim(coalesce(p_name, '')), '') is null then
    raise exception 'lt_sync: a person code needs a name' using errcode = '22023';
  end if;
  if (select count(*) from public.lt_person p where p.library_id = v) >= 200 then
    raise exception 'lt_sync: this library already has 200 person codes' using errcode = '54000';
  end if;
  insert into public.lt_person (library_id, id, name, code_hash)
  values (v, p_id, left(trim(p_name), 40), p_hash);
  return jsonb_build_object('ok', true, 'id', p_id);
end
$$;

-- Rename a person, or turn their code off (true) or on again (false). Null leaves that one.
create or replace function public.lt_people_set(p_code text, p_id text, p_name text, p_off boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v uuid := public.lt_owner_for(p_code);
begin
  update public.lt_person p
     set name = coalesce(nullif(left(trim(p_name), 40), ''), p.name),
         off_at = case when p_off is null then p.off_at when p_off then coalesce(p.off_at, now()) else null end
   where p.library_id = v and p.id = p_id;
  if not found then
    raise exception 'lt_sync: no such person' using errcode = 'P0002';
  end if;
  return jsonb_build_object('ok', true);
end
$$;

-- Remove a person code for good (their computers stay, and become the owner's to see).
create or replace function public.lt_people_drop(p_code text, p_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v uuid := public.lt_owner_for(p_code);
begin
  delete from public.lt_person p where p.library_id = v and p.id = p_id;
  update public.lt_device d set person = null where d.library_id = v and d.person = p_id;
  return jsonb_build_object('ok', true);
end
$$;

revoke all on function public.lt_dev_mine(uuid, text, text)              from public, anon, authenticated;
revoke all on function public.lt_owner_for(text)                         from public, anon, authenticated;
revoke all on function public.lt_people_list(text)                       from public;
revoke all on function public.lt_people_add(text, text, text, text)      from public;
revoke all on function public.lt_people_set(text, text, text, boolean)   from public;
revoke all on function public.lt_people_drop(text, text)                 from public;
grant execute on function public.lt_people_list(text)                     to anon, authenticated;
grant execute on function public.lt_people_add(text, text, text, text)    to anon, authenticated;
grant execute on function public.lt_people_set(text, text, text, boolean) to anon, authenticated;
grant execute on function public.lt_people_drop(text, text)               to anon, authenticated;
comment on function public.lt_dev_mine(uuid, text, text) is
  'Lower Thirds Engine computer tabs: may this code touch that computer? Internal, not callable from the API.';
comment on function public.lt_owner_for(text) is
  'Lower Thirds Engine person codes: the library, for its own sync code only. Internal, not callable from the API.';
comment on function public.lt_people_list(text) is
  'Lower Thirds Engine person codes. Executable by anon ON PURPOSE: it needs a library''s own sync code and reaches only that library. Do not revoke: the consoles call it.';
comment on function public.lt_people_add(text, text, text, text) is
  'Lower Thirds Engine person codes. Executable by anon ON PURPOSE: it needs a library''s own sync code and reaches only that library. Do not revoke: the consoles call it.';
comment on function public.lt_people_set(text, text, text, boolean) is
  'Lower Thirds Engine person codes. Executable by anon ON PURPOSE: it needs a library''s own sync code and reaches only that library. Do not revoke: the consoles call it.';
comment on function public.lt_people_drop(text, text) is
  'Lower Thirds Engine person codes. Executable by anon ON PURPOSE: it needs a library''s own sync code and reaches only that library. Do not revoke: the consoles call it.';
