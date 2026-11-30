-- =====================================================================
-- 10. dosya: gruba katılma isteği + hesapsız oyuncuyu hesaba bağlama.
-- * Davet linkiyle gelen kullanıcı doğrudan üye olmaz; istek gönderir.
-- * Yönetici isteği onaylar ya da reddeder. Onaylarken kişiyi gruptaki
--   hesapsız bir oyuncuyla birleştirebilir: o oyuncunun maçları, aldığı
--   oylar ve ratingi kullanıcının hesabına geçer.
-- * Kullanıcı istek gönderirken "gruptaki şu kayıt benim" diye öneride
--   bulunabilir; son kararı yönetici verir.
-- Sıra: ... → 009 → bu dosya. SQL Editor'de bir kez çalıştırılır.
-- =====================================================================

create table if not exists public.group_join_requests (
  group_id uuid not null references public.groups (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  claim_player_id uuid references public.players (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (group_id, player_id)
);

alter table public.group_join_requests enable row level security;
grant select, delete on public.group_join_requests to authenticated;

drop policy if exists "kendi isteğim ya da yöneticisi olduğum grup" on public.group_join_requests;
create policy "kendi isteğim ya da yöneticisi olduğum grup" on public.group_join_requests
  for select to authenticated
  using (player_id = my_player_id() or is_group_admin(group_id));

drop policy if exists "isteğini geri çeker ya da yönetici reddeder" on public.group_join_requests;
create policy "isteğini geri çeker ya da yönetici reddeder" on public.group_join_requests
  for delete to authenticated
  using (player_id = my_player_id() or is_group_admin(group_id));

-- Davet kodunu bilen, gruptaki hesapsız oyuncuları görür ("bu kayıt benim" seçimi için)
create or replace function public.invite_guests(p_code text)
returns table (player_id uuid, name text)
language sql stable security definer set search_path = public as $$
  select p.id, p.name
  from groups g
  join group_members m on m.group_id = g.id
  join players p on p.id = m.player_id
  where g.invite_code = upper(regexp_replace(p_code, '\s', '', 'g')) and p.user_id is null
  order by p.name
$$;

-- Davet linkiyle katılma: artık istek oluşturur (zaten üyeyse grubu döndürür)
drop function if exists public.join_group(text);
create or replace function public.join_group(p_code text, p_claim uuid default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := my_player_id();
  gid uuid;
begin
  if me is null then raise exception 'Önce oyuncu profilini oluştur.'; end if;
  select id into gid from groups where invite_code = upper(regexp_replace(p_code, '\s', '', 'g'));
  if gid is null then raise exception 'Bu kodla bir grup bulunamadı.'; end if;
  if exists (select 1 from group_members where group_id = gid and player_id = me) then return gid; end if;
  -- Önerilen kayıt bu grubun hesapsız üyesi olmalı
  if p_claim is not null and not exists (
    select 1 from group_members m join players p on p.id = m.player_id
    where m.group_id = gid and p.id = p_claim and p.user_id is null
  ) then p_claim := null; end if;
  insert into group_join_requests (group_id, player_id, claim_player_id) values (gid, me, p_claim)
  on conflict (group_id, player_id) do update set claim_player_id = excluded.claim_player_id, created_at = now();
  return gid;
end $$;

-- src oyuncusunun tüm kayıtlarını dst'ye taşır ve src'yi siler (sadece onay fonksiyonu kullanır)
create or replace function public.merge_player_into(src uuid, dst uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  uid uuid;
begin
  select user_id into uid from players where id = src;

  -- Grup üyelikleri (yöneticilik korunur)
  insert into group_members (group_id, player_id, is_admin)
    select group_id, dst, is_admin from group_members where player_id = src
  on conflict (group_id, player_id) do update set is_admin = group_members.is_admin or excluded.is_admin;
  delete from group_members where player_id = src;

  -- Katılım
  delete from attendance a where a.player_id = src and exists (select 1 from attendance b where b.match_id = a.match_id and b.player_id = dst);
  update attendance set player_id = dst where player_id = src;

  -- Maç oyları (çakışan ve kendine oy olacaklar silinir)
  delete from votes v where (v.voter_id = src and v.target_id = dst) or (v.voter_id = dst and v.target_id = src);
  delete from votes v where v.voter_id = src and exists (select 1 from votes w where w.match_id = v.match_id and w.voter_id = dst and w.target_id = v.target_id);
  update votes set voter_id = dst where voter_id = src;
  delete from votes v where v.target_id = src and exists (select 1 from votes w where w.match_id = v.match_id and w.voter_id = v.voter_id and w.target_id = dst);
  update votes set target_id = dst where target_id = src;

  -- İlk değerlendirmeler
  delete from base_votes v where (v.voter_id = src and v.target_id = dst) or (v.voter_id = dst and v.target_id = src);
  delete from base_votes v where v.voter_id = src and exists (select 1 from base_votes w where w.voter_id = dst and w.target_id = v.target_id);
  update base_votes set voter_id = dst where voter_id = src;
  delete from base_votes v where v.target_id = src and exists (select 1 from base_votes w where w.voter_id = v.voter_id and w.target_id = dst);
  update base_votes set target_id = dst where target_id = src;

  -- Gol bildirimleri
  delete from goal_claims c where c.player_id = src and exists (select 1 from goal_claims d where d.match_id = c.match_id and d.player_id = dst);
  update goal_claims set player_id = dst where player_id = src;

  -- MVP oyları
  delete from mvp_votes v where (v.voter_id = src and v.player_id = dst) or (v.voter_id = dst and v.player_id = src);
  delete from mvp_votes v where v.voter_id = src and exists (select 1 from mvp_votes w where w.match_id = v.match_id and w.voter_id = dst);
  update mvp_votes set voter_id = dst where voter_id = src;
  update mvp_votes set player_id = dst where player_id = src;

  -- İlanlar ve istekler
  update opponent_ads set owner_id = dst where owner_id = src;
  delete from group_join_requests where player_id = src;

  -- Kadrolar ve goller (jsonb içindeki oyuncu kimlikleri)
  update matches set
    team_a = replace(team_a::text, src::text, dst::text)::jsonb,
    team_b = replace(team_b::text, src::text, dst::text)::jsonb,
    goals = replace(goals::text, src::text, dst::text)::jsonb
  where team_a::text like '%' || src::text || '%' or team_b::text like '%' || src::text || '%' or goals::text like '%' || src::text || '%';

  -- Hesap hesapsız oyuncuya geçer; profil bilgileri (ad, numara, mevki...) kullanıcının kendi profilinden alınır
  update players set user_id = null where id = src;
  update players d set
    user_id = uid,
    name = s.name, number = s.number, foot = s.foot, size = s.size,
    position = s.position, position2 = s.position2,
    legacy_rating = d.legacy_rating or s.legacy_rating
  from players s
  where d.id = dst and s.id = src;
  delete from players where id = src;
end $$;
revoke all on function public.merge_player_into(uuid, uuid) from public, anon, authenticated;

-- Yönetici isteği onaylar. merge_into verilirse kişi o hesapsız oyuncuyla birleştirilir.
create or replace function public.approve_join_request(g uuid, pid uuid, merge_into uuid default null)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_group_admin(g) then raise exception 'Sadece yönetici yapabilir.'; end if;
  if not exists (select 1 from group_join_requests where group_id = g and player_id = pid) then
    raise exception 'İstek bulunamadı.';
  end if;
  delete from group_join_requests where group_id = g and player_id = pid;
  if merge_into is null then
    insert into group_members (group_id, player_id) values (g, pid) on conflict do nothing;
    return;
  end if;
  if not exists (
    select 1 from group_members m join players p on p.id = m.player_id
    where m.group_id = g and p.id = merge_into and p.user_id is null
  ) then raise exception 'Seçilen oyuncu bu grubun hesapsız üyesi değil.'; end if;
  perform merge_player_into(pid, merge_into);
end $$;

-- Kayıt olurken hesapsız oyuncuyu doğrudan sahiplenme kapatıldı:
-- artık sadece katılma isteği + yönetici onayıyla birleştirilir.
create or replace function public.claim_player(pid uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  raise exception 'Hesapsız kayıtlar gruba katılma isteğinde yönetici onayıyla bağlanır.';
end $$;
