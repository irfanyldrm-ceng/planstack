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

-- PDF'ler ve ders dosyaları: herkese kapalı alan, dosya başına en çok 50 MB, kişi başına yaklaşık 500 MB. Dosya yolu: <kullanıcı>/<kayıt>.<uzantı>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pdf', 'pdf', false, 52428800, null);

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create function private.pdf_yeri_var() returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(sum((o.metadata ->> 'size')::bigint), 0) < 524288000
  from storage.objects o
  where o.bucket_id = 'pdf' and (storage.foldername(o.name))[1] = (select auth.uid())::text
$$;
revoke execute on function private.pdf_yeri_var() from public, anon;
grant execute on function private.pdf_yeri_var() to authenticated;

create policy "kendi pdflerimi gor" on storage.objects for select to authenticated
  using (bucket_id = 'pdf' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.izinli()));
create policy "kendi klasorume pdf yukle" on storage.objects for insert to authenticated
  with check (bucket_id = 'pdf' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.izinli()) and (select private.pdf_yeri_var()));
create policy "kendi pdfimi degistir" on storage.objects for update to authenticated
  using (bucket_id = 'pdf' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.izinli()))
  with check (bucket_id = 'pdf' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.izinli()));
create policy "kendi pdfimi sil" on storage.objects for delete to authenticated
  using (bucket_id = 'pdf' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.izinli()));
