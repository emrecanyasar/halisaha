-- =====================================================================
-- 7. dosya: min-max normalizasyonu (z-skor ile karşılaştırmak için).
-- Her oy verenin en düşük puanı 0, en yüksek puanı 1 sayılır; sonra bu değer
-- herkesin tipik aralığına çevrilir (oy verenlerin en düşüklerinin ortalaması
-- ile en yüksiklerinin ortalaması arası). Örn. biri 2-10, diğeri 6-10 veriyorsa
-- ortak aralık 4-10 olur: ikincinin 8'i (0,5) → 7, birincinin 8'i (0,75) → 8,5.
-- Maç oylarında kişinin aralığı o maçta verdiği puanlardan, ilk değerlendirmede
-- verdiği tüm değerlendirmelerden ölçülür.
-- Sıra: ... → 006 → bu dosya. SQL Editor'de bir kez çalıştırılır.
-- =====================================================================

create or replace function public.norm_mm(x numeric, vmin numeric, vmax numeric, gmin numeric, gmax numeric)
returns numeric
language sql immutable as $$
  select greatest(1, least(10,
    case when x is null then null
         when vmax = vmin then (gmin + gmax) / 2
         else gmin + (gmax - gmin) * (x - vmin) / (vmax - vmin) end))
$$;

create or replace function public.all_player_averages_minmax()
returns table (player_id uuid, match_id uuid, match_date date, match_time text, votes int,
               hucum numeric, teknik numeric, pas numeric, savunma numeric, fizik numeric, hiz numeric)
language sql stable security definer set search_path = public as $$
  with v as (
    select v.match_id, v.voter_id, v.target_id, v.hucum, v.teknik, v.pas, v.savunma, v.fizik,
           coalesce(v.hiz, v.fizik) as hiz
    from votes v
    where is_revealed(v.match_id)
  ),
  vals as (
    select match_id, voter_id, x
    from v cross join lateral (values (hucum), (teknik), (pas), (savunma), (fizik)) t (x)
  ),
  voter as (select match_id, voter_id, min(x)::numeric as mn, max(x)::numeric as mx from vals group by match_id, voter_id),
  glob as (select match_id, avg(mn) as gmin, avg(mx) as gmax from voter group by match_id),
  n as (
    select v.match_id, v.target_id,
           norm_mm(v.hucum, vo.mn, vo.mx, g.gmin, g.gmax) as hucum,
           norm_mm(v.teknik, vo.mn, vo.mx, g.gmin, g.gmax) as teknik,
           norm_mm(v.pas, vo.mn, vo.mx, g.gmin, g.gmax) as pas,
           norm_mm(v.savunma, vo.mn, vo.mx, g.gmin, g.gmax) as savunma,
           norm_mm(v.fizik, vo.mn, vo.mx, g.gmin, g.gmax) as fizik,
           norm_mm(v.hiz, vo.mn, vo.mx, g.gmin, g.gmax) as hiz
    from v
    join voter vo on vo.match_id = v.match_id and vo.voter_id = v.voter_id
    join glob g on g.match_id = v.match_id
  )
  select n.target_id, m.id, m.date, m.time, count(*)::int,
         avg(n.hucum), avg(n.teknik), avg(n.pas), avg(n.savunma), avg(n.fizik), avg(n.hiz)
  from n
  join matches m on m.id = n.match_id
  group by n.target_id, m.id, m.date, m.time
$$;

create or replace function public.all_player_base_minmax()
returns table (player_id uuid, vote_count int, required int,
               hucum numeric, teknik numeric, pas numeric, savunma numeric, fizik numeric, hiz numeric)
language sql stable security definer set search_path = public as $$
  with b as (
    select voter_id, target_id, hucum, teknik, pas, savunma, fizik, coalesce(hiz, fizik) as hiz
    from base_votes
    where hucum is not null
  ),
  vals as (
    select voter_id, x
    from b cross join lateral (values (hucum), (teknik), (pas), (savunma), (fizik)) t (x)
  ),
  voter as (select voter_id, min(x)::numeric as mn, max(x)::numeric as mx from vals group by voter_id),
  glob as (select avg(mn) as gmin, avg(mx) as gmax from voter),
  n as (
    select b.target_id,
           norm_mm(b.hucum, vo.mn, vo.mx, g.gmin, g.gmax) as hucum,
           norm_mm(b.teknik, vo.mn, vo.mx, g.gmin, g.gmax) as teknik,
           norm_mm(b.pas, vo.mn, vo.mx, g.gmin, g.gmax) as pas,
           norm_mm(b.savunma, vo.mn, vo.mx, g.gmin, g.gmax) as savunma,
           norm_mm(b.fizik, vo.mn, vo.mx, g.gmin, g.gmax) as fizik,
           norm_mm(b.hiz, vo.mn, vo.mx, g.gmin, g.gmax) as hiz
    from b
    join voter vo on vo.voter_id = b.voter_id
    cross join glob g
  ),
  agg as (
    select target_id, count(*)::int as c,
           avg(hucum) as hucum, avg(teknik) as teknik, avg(pas) as pas,
           avg(savunma) as savunma, avg(fizik) as fizik, avg(hiz) as hiz
    from n
    group by target_id
  )
  select p.id, coalesce(a.c, 0), pb.required,
         case when coalesce(a.c, 0) >= pb.required then a.hucum end,
         case when coalesce(a.c, 0) >= pb.required then a.teknik end,
         case when coalesce(a.c, 0) >= pb.required then a.pas end,
         case when coalesce(a.c, 0) >= pb.required then a.savunma end,
         case when coalesce(a.c, 0) >= pb.required then a.fizik end,
         case when coalesce(a.c, 0) >= pb.required then a.hiz end
  from players p
  left join agg a on a.target_id = p.id
  cross join lateral player_base(p.id) pb
$$;
