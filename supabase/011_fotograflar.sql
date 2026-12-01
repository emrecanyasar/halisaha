-- =====================================================================
-- 11. dosya: oyuncu fotoğrafı ve grup kapak fotoğrafı.
-- * Fotoğraflar Supabase Storage'daki herkese açık "fotograflar" kovasında.
-- * Oyuncu kendi fotoğrafını yükler (yönetici, hesapsız oyuncusununkini de).
-- * Grup kapağını grubun yöneticisi yükler.
-- * Tarayıcı fotoğrafı yüklemeden önce küçültür (en fazla ~1 MB'a izin var).
-- Sıra: ... → 010 → bu dosya. SQL Editor'de bir kez çalıştırılır.
-- =====================================================================

alter table public.players add column if not exists photo_url text;
alter table public.groups add column if not exists cover_url text;

grant update (photo_url) on public.players to authenticated;
grant select (cover_url) on public.groups to anon, authenticated;
grant update (cover_url) on public.groups to authenticated;

-- Kova: herkese açık okuma, 1 MB sınır, sadece resim
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotograflar', 'fotograflar', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

-- Dosya yolları: oyuncu/<oyuncu id>/<dosya>  ·  grup/<grup id>/<dosya>
create or replace function public.can_write_photo(path text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  parts text[] := string_to_array(path, '/');
  target uuid;
begin
  if array_length(parts, 1) <> 3 then return false; end if;
  begin
    target := parts[2]::uuid;
  exception when others then
    return false;
  end;
  if parts[1] = 'oyuncu' then
    return exists (
      select 1 from players p
      where p.id = target and (p.user_id = auth.uid() or (p.user_id is null and admin_of_player(p.id)))
    );
  elsif parts[1] = 'grup' then
    return is_group_admin(target);
  end if;
  return false;
end $$;

drop policy if exists "fotoğraflar herkese açık" on storage.objects;
create policy "fotoğraflar herkese açık" on storage.objects
  for select to anon, authenticated using (bucket_id = 'fotograflar');

drop policy if exists "kendi fotoğrafını yükler" on storage.objects;
create policy "kendi fotoğrafını yükler" on storage.objects
  for insert to authenticated with check (bucket_id = 'fotograflar' and public.can_write_photo(name));

drop policy if exists "kendi fotoğrafını değiştirir" on storage.objects;
create policy "kendi fotoğrafını değiştirir" on storage.objects
  for update to authenticated using (bucket_id = 'fotograflar' and public.can_write_photo(name))
  with check (bucket_id = 'fotograflar' and public.can_write_photo(name));

drop policy if exists "kendi fotoğrafını siler" on storage.objects;
create policy "kendi fotoğrafını siler" on storage.objects
  for delete to authenticated using (bucket_id = 'fotograflar' and public.can_write_photo(name));

-- Kaleci özellikleri değişti: hız alanı kalecide artık "Karşı karşıya".
-- Eski kaleci oylarında bu alan sorulmadığı için varsayılan değerle kaydedilmişti;
-- eski "Uçma / Çıkış" (birebirde çıkış dahil) puanı karşı karşıya puanı olarak kopyalanır.
update public.votes v set hiz = v.fizik
from public.players p
where p.id = v.target_id and p.position = 'KL' and v.created_at < '2026-12-01T00:00:00+03:00';
