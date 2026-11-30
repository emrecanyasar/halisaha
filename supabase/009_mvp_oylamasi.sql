-- =====================================================================
-- 9. dosya: maç sonu "Maçın oyuncusu kim?" oylaması.
-- Maçta oynayan herkes, oylama açıkken kendisi dışında bir oyuncuyu seçer.
-- Kimin kimi seçtiği kimseye görünmez; sonuçlar açılınca sadece oyuncu
-- başına kaç oy aldığı döner. En çok oy alan maçın oyuncusu olur ve maç
-- puanına ekstra bonus alır (sitede hesaplanır).
-- Sıra: ... → 008 → bu dosya. SQL Editor'de bir kez çalıştırılır.
-- =====================================================================

create table if not exists public.mvp_votes (
  match_id uuid not null references public.matches (id) on delete cascade,
  voter_id uuid not null references public.players (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (match_id, voter_id),
  check (voter_id <> player_id)
);
create index if not exists mvp_votes_match_idx on public.mvp_votes (match_id);

alter table public.mvp_votes enable row level security;
grant select, insert, update, delete on public.mvp_votes to authenticated;

drop policy if exists "sadece kendi mvp oyum" on public.mvp_votes;
create policy "sadece kendi mvp oyum" on public.mvp_votes
  for select to authenticated
  using (voter_id = my_player_id());

drop policy if exists "maçta oynayan, oylama açıkken mvp seçer" on public.mvp_votes;
create policy "maçta oynayan, oylama açıkken mvp seçer" on public.mvp_votes
  for insert to authenticated
  with check (
    voter_id = my_player_id() and exists (
      select 1 from matches m
      where m.id = mvp_votes.match_id and m.status = 'finished' and not is_revealed(m.id)
        and mvp_votes.voter_id = any (match_participants(m)) and mvp_votes.player_id = any (match_participants(m))
    )
  );

drop policy if exists "oylama açıkken mvp oyunu değiştirir" on public.mvp_votes;
create policy "oylama açıkken mvp oyunu değiştirir" on public.mvp_votes
  for update to authenticated
  using (voter_id = my_player_id())
  with check (
    voter_id = my_player_id() and exists (
      select 1 from matches m
      where m.id = mvp_votes.match_id and m.status = 'finished' and not is_revealed(m.id)
        and mvp_votes.voter_id = any (match_participants(m)) and mvp_votes.player_id = any (match_participants(m))
    )
  );

drop policy if exists "oylama açıkken mvp oyunu siler" on public.mvp_votes;
create policy "oylama açıkken mvp oyunu siler" on public.mvp_votes
  for delete to authenticated
  using (voter_id = my_player_id() and not is_revealed(match_id));

-- Sonuçları açılmış maçlarda oyuncu başına MVP oyu sayısı (kimin kimi seçtiği dönmez)
create or replace function public.all_mvp_votes()
returns table (match_id uuid, player_id uuid, votes int)
language sql stable security definer set search_path = public as $$
  select v.match_id, v.player_id, count(*)::int
  from mvp_votes v
  join matches m on m.id = v.match_id
  where is_revealed(m.id)
  group by v.match_id, v.player_id
$$;
grant execute on function public.all_mvp_votes() to anon, authenticated;

-- Maç yeniden açılınca MVP oyları da silinir
create or replace function public.reopen_match(mid uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  g uuid;
begin
  select group_id into g from matches where id = mid;
  if g is null or not is_group_admin(g) then raise exception 'Sadece yönetici yapabilir.'; end if;
  delete from votes where match_id = mid;
  delete from mvp_votes where match_id = mid;
  update matches set status = 'planned', voting_closed = false where id = mid;
end $$;
