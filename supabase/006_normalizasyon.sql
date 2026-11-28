-- =====================================================================
-- 6. dosya: normalize edilmiş ratingler (karşılaştırma için).
-- Her oy verenin puanlama alışkanlığı düzeltilir: biri hep 6-10 arası,
-- diğeri 2-9 arası veriyorsa, ikisinin puanları ortak bir ölçeğe çevrilir.
--   normalize puan = genel ortalama + genel sapma × (puan − kişinin ortalaması) / kişinin sapması
-- Maç oylarında kişinin ortalaması ve sapması o maçta verdiği puanlardan,
-- ilk değerlendirmede kişinin verdiği tüm değerlendirmelerden hesaplanır.
-- Oyların kendisi yine dönmez; sadece ortalamalar.
-- Sıra: ... → 005 → bu dosya. SQL Editor'de bir kez çalıştırılır.
-- =====================================================================

-- Tek bir puanı normalize eder (1-10 arasında tutar). Kişi hep aynı puanı verdiyse genel ortalama.
create or replace function public.norm_val(x numeric, vmu numeric, vsd numeric, gmu numeric, gsd numeric)
returns numeric
language sql immutable as $$
  select greatest(1, least(10,
    case when x is null then null
         when coalesce(vsd, 0) = 0 then gmu
         else gmu + coalesce(gsd, 0) * (x - vmu) / vsd end))
$$;

-- Maç oyları: oyuncu başına, sonuçları açılmış maçlarda normalize özellik ortalamaları
create or replace function public.all_player_averages_norm()
returns table (player_id uuid, match_id uuid, match_date date, match_time text, votes int,
               hucum numeric, teknik numeric, pas numeric, savunma numeric, fizik numeric, hiz numeric)
language sql stable security definer set search_path = public as $$
  with v as (
    select v.match_id, v.voter_id, v.target_id, v.hucum, v.teknik, v.pas, v.savunma, v.fizik,
           coalesce(v.hiz, v.fizik) as hiz
    from votes v
    where is_revealed(v.match_id)
  ),
  -- kişinin alışkanlığı 5 temel özellikten (hız kaleciler için sorulmadığı için dışarıda)
  vals as (
    select match_id, voter_id, x
    from v cross join lateral (values (hucum), (teknik), (pas), (savunma), (fizik)) t (x)
  ),
  voter as (select match_id, voter_id, avg(x) as mu, stddev_pop(x) as sd from vals group by match_id, voter_id),
  glob as (select match_id, avg(x) as mu, stddev_pop(x) as sd from vals group by match_id),
  n as (
    select v.match_id, v.target_id,
           norm_val(v.hucum, vo.mu, vo.sd, g.mu, g.sd) as hucum,
           norm_val(v.teknik, vo.mu, vo.sd, g.mu, g.sd) as teknik,
           norm_val(v.pas, vo.mu, vo.sd, g.mu, g.sd) as pas,
           norm_val(v.savunma, vo.mu, vo.sd, g.mu, g.sd) as savunma,
           norm_val(v.fizik, vo.mu, vo.sd, g.mu, g.sd) as fizik,
           norm_val(v.hiz, vo.mu, vo.sd, g.mu, g.sd) as hiz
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

-- İlk değerlendirme: oyuncu başına normalize ortalamalar (yeterli değerlendirme yoksa gizli)
create or replace function public.all_player_base_norm()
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
  voter as (select voter_id, avg(x) as mu, stddev_pop(x) as sd from vals group by voter_id),
  glob as (select avg(x) as mu, stddev_pop(x) as sd from vals),
  n as (
    select b.target_id,
           norm_val(b.hucum, vo.mu, vo.sd, g.mu, g.sd) as hucum,
           norm_val(b.teknik, vo.mu, vo.sd, g.mu, g.sd) as teknik,
           norm_val(b.pas, vo.mu, vo.sd, g.mu, g.sd) as pas,
           norm_val(b.savunma, vo.mu, vo.sd, g.mu, g.sd) as savunma,
           norm_val(b.fizik, vo.mu, vo.sd, g.mu, g.sd) as fizik,
           norm_val(b.hiz, vo.mu, vo.sd, g.mu, g.sd) as hiz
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
