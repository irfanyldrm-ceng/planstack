-- Supabase > SQL Editor'e yapıştırıp bir kez çalıştır.
create table public.items (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null check (length(id) <= 80),
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- Herkes yalnızca kendi kayıtlarını görür ve değiştirir
alter table public.items enable row level security;
create policy "kendi kayitlarim" on public.items for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.items from anon;
grant select, insert, update, delete on public.items to authenticated;

-- Telefonda yapılan değişiklik sitede hemen görünsün
alter publication supabase_realtime add table public.items;
