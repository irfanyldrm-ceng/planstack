-- Supabase > SQL Editor'de bir kez çalıştırılır.

-- Davet listesi. Boşsa Google hesabı olan herkes girebilir; doluysa yalnızca listedekiler.
create table public.davetliler (
  email text primary key
);
alter table public.davetliler enable row level security;
revoke all on public.davetliler from anon, authenticated;

create function public.izinli() returns boolean
language sql stable security definer set search_path = ''
as $$
  select not exists (select 1 from public.davetliler)
      or exists (select 1 from public.davetliler d where lower(d.email) = lower((select auth.jwt()) ->> 'email'))
$$;
revoke execute on function public.izinli() from public, anon;
grant execute on function public.izinli() to authenticated;

create table public.items (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null check (length(id) <= 80),
  data jsonb not null check (octet_length(data::text) <= 60000),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- Herkes yalnızca kendi kayıtlarını görür ve değiştirir
alter table public.items enable row level security;
create policy "kendi kayitlarim" on public.items for all to authenticated
  using (user_id = (select auth.uid()) and (select public.izinli()))
  with check (user_id = (select auth.uid()) and (select public.izinli()));

revoke all on public.items from anon;
grant select, insert, update, delete on public.items to authenticated;

-- Telefonda yapılan değişiklik sitede hemen görünsün
alter publication supabase_realtime add table public.items;
