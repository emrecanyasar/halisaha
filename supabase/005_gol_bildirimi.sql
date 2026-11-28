-- =====================================================================
-- 5. dosya: oyuncuların kendi gol / asist bildirimi.
-- Maç bitince yönetici sadece skoru girer; maçta oynayanlar kendi gol ve
-- asist sayısını bildirir; yönetici skorla karşılaştırıp onaylayınca
-- golcüler görünür. Bildirimleri sadece kişinin kendisi ve yöneticiler görür.
-- Sıra: ... → 004 → bu dosya. SQL Editor'de bir kez çalıştırılır.
-- =====================================================================

-- true = gol / asistler yönetici onayı bekliyor (golcüler gizli)
alter table public.matches add column if not exists goals_pending boolean not null default false;

create table if not exists public.goal_claims (
  match_id uuid not null references public.matches (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  goals smallint not null default 0 check (goals between 0 and 30),
  assists smallint not null default 0 check (assists between 0 and 30),
  updated_at timestamptz not null default now(),
  primary key (match_id, player_id)
);

alter table public.goal_claims enable row level security;
grant select, insert, update, delete on public.goal_claims to authenticated;

drop policy if exists "kendi bildirimim ya da yöneticisi olduğum maç" on public.goal_claims;
create policy "kendi bildirimim ya da yöneticisi olduğum maç" on public.goal_claims
  for select to authenticated
  using (
    player_id = my_player_id()
    or exists (select 1 from matches m where m.id = goal_claims.match_id and is_group_admin(m.group_id))
  );

drop policy if exists "maçta oynayan, onay beklerken bildirir" on public.goal_claims;
create policy "maçta oynayan, onay beklerken bildirir" on public.goal_claims
  for insert to authenticated
  with check (
    player_id = my_player_id() and exists (
      select 1 from matches m
      where m.id = goal_claims.match_id and m.status = 'finished' and m.goals_pending
        and goal_claims.player_id = any (match_participants(m))
    )
  );

drop policy if exists "onay beklerken bildirimini değiştirir" on public.goal_claims;
create policy "onay beklerken bildirimini değiştirir" on public.goal_claims
  for update to authenticated
  using (player_id = my_player_id())
  with check (
    player_id = my_player_id() and exists (
      select 1 from matches m
      where m.id = goal_claims.match_id and m.status = 'finished' and m.goals_pending
        and goal_claims.player_id = any (match_participants(m))
    )
  );

drop policy if exists "kendi bildirimini ya da yönetici siler" on public.goal_claims;
create policy "kendi bildirimini ya da yönetici siler" on public.goal_claims
  for delete to authenticated
  using (
    player_id = my_player_id()
    or exists (select 1 from matches m where m.id = goal_claims.match_id and is_group_admin(m.group_id))
  );
