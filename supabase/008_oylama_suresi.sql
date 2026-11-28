-- =====================================================================
-- 8. dosya: oylama süresi ve oy verenlerin listesi.
-- * Yönetici maçı bitirirken oylama süresi belirler; süre dolunca oylama
--   kendiliğinden kapanır (herkes oy verince zaten kapanıyordu).
--   Yönetici isterse ek süre verip oylamayı yeniden açabilir.
-- * Maçta kimin oy verdiği görünür (kime ne verdiği yine asla görünmez).
-- Sıra: ... → 007 → bu dosya. SQL Editor'de bir kez çalıştırılır.
-- =====================================================================

alter table public.matches add column if not exists voting_deadline timestamptz;

-- Sonuçlar açık mı? Oylama kapatıldıysa, süresi dolduysa ya da herkes herkese oy verdiyse.
create or replace function public.is_revealed(mid uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  m matches;
  p uuid[];
  n int;
begin
  select * into m from matches where id = mid;
  if not found or m.status <> 'finished' then return false; end if;
  if m.voting_closed then return true; end if;
  if m.voting_deadline is not null and now() >= m.voting_deadline then return true; end if;
  p := match_participants(m);
  n := cardinality(p);
  if n < 2 then return false; end if;
  return (
    select count(*) from votes v
    where v.match_id = mid and v.voter_id = any (p) and v.target_id = any (p)
  ) >= n * (n - 1);
end $$;

-- Görülebilen bitmiş maçlarda oyunu tamamlayanlar (sadece kim; puanlar dönmez)
create or replace function public.match_voters()
returns table (match_id uuid, player_id uuid)
language sql stable security definer set search_path = public as $$
  select m.id, t.voter
  from matches m
  cross join lateral unnest(match_participants(m)) as t (voter)
  where m.status = 'finished' and can_see_group(m.group_id)
    and (
      select count(*) from votes v
      where v.match_id = m.id and v.voter_id = t.voter
        and v.target_id = any (match_participants(m)) and v.target_id <> t.voter
    ) >= cardinality(match_participants(m)) - 1
$$;
