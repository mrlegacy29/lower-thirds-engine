-- Lower Thirds Engine: cloud sync for the preset library.
--
-- Run this once in a Supabase project (SQL editor, or as a migration). The console's
-- "Cloud sync" panel then signs in to that project with an email + password login from its
-- Authentication users, and keeps the saved looks the same on every PC signed in as that
-- login. Safe to run again: it only creates what is missing and replaces its own functions
-- and policies.
--
--   lt_library          one row per login: the folders + saved looks (images replaced by
--                       references) and the ProPresenter label list. `rev` goes up by exactly
--                       one per write, and a client writes with `rev=eq.<what it last saw>`,
--                       so two PCs can never silently overwrite each other.
--   lt_media            the embedded images (base64 data: URIs), stored once each under
--                       their content hash. Written once, never changed.
--   lt_library_history  the last 40 versions of each library, written by a trigger, so a
--                       bad sync can be undone (copy `data` back into lt_library, rev + 1).
--
-- Row-level security: a login only ever sees and writes its own rows. The public (anon)
-- key alone reads nothing. Nothing can delete a library row or a history row from a client.

create table if not exists public.lt_library (
  user_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  rev        bigint not null default 1 check (rev >= 1),
  updated_at timestamptz not null default now(),
  updated_by text check (updated_by is null or char_length(updated_by) <= 80)
);
comment on table public.lt_library is
  'Lower Thirds Engine preset library, one row per login. Written by the console with compare-and-set on rev (rev must step by one). Previous versions: lt_library_history.';

create table if not exists public.lt_library_history (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  rev         bigint not null,
  data        jsonb not null,
  updated_by  text,
  updated_at  timestamptz,
  archived_at timestamptz not null default now()
);
create index if not exists lt_library_history_user_idx on public.lt_library_history (user_id, id desc);
comment on table public.lt_library_history is
  'Lower Thirds Engine: the last 40 versions of each lt_library row, written only by trigger lt_library_guard. Restore: update lt_library set data = <a data from here>, rev = rev + 1.';

create table if not exists public.lt_media (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  hash       text not null check (hash ~ '^[0-9a-f]{16,64}$'),
  data       text not null check (left(data, 5) = 'data:'),
  created_at timestamptz not null default now(),
  primary key (user_id, hash)
);
comment on table public.lt_media is
  'Lower Thirds Engine: embedded images of saved looks, one row per distinct image (content hash). Immutable.';

-- rev steps by exactly one, updated_at is the server's clock, and the version being
-- replaced is archived (the newest 40 per login are kept).
create or replace function public.lt_library_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.rev := 1;
    new.updated_at := now();
    return new;
  end if;
  if new.user_id is distinct from old.user_id then
    raise exception 'lt_library: user_id cannot change';
  end if;
  if new.rev is distinct from old.rev + 1 then
    raise exception 'lt_library: rev must go from % to %', old.rev, old.rev + 1;
  end if;
  new.updated_at := now();
  insert into public.lt_library_history (user_id, rev, data, updated_by, updated_at)
  values (old.user_id, old.rev, old.data, old.updated_by, old.updated_at);
  delete from public.lt_library_history h
   where h.user_id = old.user_id
     and h.id < (select min(k.id) from (select x.id from public.lt_library_history x
                                         where x.user_id = old.user_id
                                         order by x.id desc limit 40) k);
  return new;
end
$$;
revoke all on function public.lt_library_guard() from public, anon, authenticated;

drop trigger if exists lt_library_guard on public.lt_library;
create trigger lt_library_guard
  before insert or update on public.lt_library
  for each row execute function public.lt_library_guard();

alter table public.lt_library         enable row level security;
alter table public.lt_library_history enable row level security;
alter table public.lt_media           enable row level security;

revoke all on public.lt_library, public.lt_library_history, public.lt_media from anon, authenticated;
grant select, insert, update on public.lt_library         to authenticated;
grant select                 on public.lt_library_history to authenticated;
grant select, insert         on public.lt_media           to authenticated;

drop policy if exists lt_library_select_own on public.lt_library;
drop policy if exists lt_library_insert_own on public.lt_library;
drop policy if exists lt_library_update_own on public.lt_library;
create policy lt_library_select_own on public.lt_library for select to authenticated
  using (user_id = (select auth.uid()));
create policy lt_library_insert_own on public.lt_library for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy lt_library_update_own on public.lt_library for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists lt_library_history_select_own on public.lt_library_history;
create policy lt_library_history_select_own on public.lt_library_history for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists lt_media_select_own on public.lt_media;
drop policy if exists lt_media_insert_own on public.lt_media;
create policy lt_media_select_own on public.lt_media for select to authenticated
  using (user_id = (select auth.uid()));
create policy lt_media_insert_own on public.lt_media for insert to authenticated
  with check (user_id = (select auth.uid()));
