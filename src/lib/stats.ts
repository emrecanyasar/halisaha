import { ATTR_KEYS, type AppData, type Attributes, type Match, type Player, type TeamSide, type Vote } from '../types'
import { avg, round1 } from './utils'
import { GENERAL_START, nextGeneral, overallOf, voteScore } from './rating'
import { mvpCounts, positionOf, serverAggregates, type NormMode } from './server'
import { BONUS, matchBonus } from './bonus'

export const teamPlayers = (m: Match, side: TeamSide) =>
  (side === 'A' ? m.teamA : m.teamB).slots.filter((s): s is string => !!s)

export const participants = (m: Match) => [...teamPlayers(m, 'A'), ...teamPlayers(m, 'B')]

export const sideOf = (m: Match, playerId: string): TeamSide | null =>
  m.teamA.slots.includes(playerId) ? 'A' : m.teamB.slots.includes(playerId) ? 'B' : null

export const score = (m: Match) => ({
  a: m.goals.filter((g) => g.team === 'A').length,
  b: m.goals.filter((g) => g.team === 'B').length,
})

export const matchVotes = (votes: Vote[], matchId: string) => votes.filter((v) => v.matchId === matchId)

/** Oylama süresi doldu mu? */
export const votingExpired = (m: Match) => !!m.votingDeadline && Date.now() >= Date.parse(m.votingDeadline)

/** Oy durumu: kaç kişi oyunu tamamladı, ben verdim mi? (Kimin oy verdiği gösterilmez) */
export const votingProgress = (m: Match, votes: Vote[], me?: string | null) => {
  const agg = serverAggregates()
  const srv = agg?.matchStats[m.id]
  if (srv) return { total: srv.total, done: srv.done, complete: srv.total > 1 && srv.done === srv.total, iVoted: srv.iVoted, voterIds: agg?.voters[m.id] ?? [] }
  const ps = participants(m)
  const mv = matchVotes(votes, m.id)
  const done = ps.filter((voter) => {
    const targets = new Set(mv.filter((v) => v.voterId === voter).map((v) => v.targetId))
    return ps.every((t) => t === voter || targets.has(t))
  })
  return { total: ps.length, done: done.length, complete: ps.length > 1 && done.length === ps.length, iVoted: !!me && done.includes(me), voterIds: done }
}

/** Sonuçlar açık mı? Oylama kapatıldıysa ya da herkes oy verdiyse. */
export const isRevealed = (m: Match, votes: Vote[]) => {
  if (m.status !== 'finished') return false
  if (m.votingClosed || votingExpired(m)) return true
  const srv = serverAggregates()?.matchStats[m.id]
  if (srv) return srv.revealed
  return votingProgress(m, votes).complete
}

export interface MatchRating {
  playerId: string
  rating: number
  votes: number
}

/** Oylar + maç bonusu (MVP bonusu hariç), yuvarlanmamış */
const ratingsBeforeMvp = (m: Match, votes: Vote[], norm: NormMode | false): Map<string, MatchRating> => {
  const out = new Map<string, MatchRating>()
  if (!isRevealed(m, votes)) return out
  const withBonus = (pid: string, raw: number) => raw + matchBonus(m, pid, positionOf(pid))
  const srv = serverAggregates()
  if (norm && !srv) return out
  if (srv) {
    // Oyuncunun bu maçtaki özellik ortalamalarından, mevkisine göre ağırlıklı
    // Maç puanı min-max normalize (M) oylardan; 'z' sadece karşılaştırma için
    const source = norm === 'z' ? srv.averagesNorm : srv.averagesMm
    for (const pid of participants(m)) {
      const e = source[pid]?.find((x) => x.matchId === m.id)
      if (e) out.set(pid, { playerId: pid, rating: withBonus(pid, voteScore(e.attrs, positionOf(pid))), votes: e.votes })
    }
    return out
  }
  const mv = matchVotes(votes, m.id)
  for (const pid of participants(m)) {
    const received = mv.filter((v) => v.targetId === pid)
    if (!received.length) continue
    out.set(pid, { playerId: pid, rating: withBonus(pid, avg(received.map((v) => voteScore(v.attrs, positionOf(pid))))), votes: received.length })
  }
  return out
}

/**
 * Maçın oyuncusu: "Maçın oyuncusu kim?" oylamasında en çok oy alan (eşitlikte maç puanı yüksek olan).
 * Hiç MVP oyu yoksa (eski maçlar) en yüksek maç puanı; bu durumda MVP bonusu verilmez.
 */
const mvpPick = (m: Match, votes: Vote[]): { playerId: string; mvpVotes: number } | null => {
  const base = ratingsBeforeMvp(m, votes, false)
  if (!base.size) return null
  const counts = mvpCounts(m.id)
  let best: { playerId: string; mvpVotes: number; rating: number } | null = null
  for (const r of base.values()) {
    const c = counts.get(r.playerId) ?? 0
    if (!best || c > best.mvpVotes || (c === best.mvpVotes && r.rating > best.rating)) best = { playerId: r.playerId, mvpVotes: c, rating: r.rating }
  }
  return best && { playerId: best.playerId, mvpVotes: best.mvpVotes }
}

/**
 * Maç ratingleri: oyuncuya verilen oyların mevkiye göre ağırlıklı ortalaması + maç bonusu
 * (onaylı gol/asist ve gol yememe) + maçın oyuncusuna ekstra bonus (bkz. bonus.ts). En fazla 10.
 * Sonuçlar açılmadıysa boş döner.
 */
export const matchRatings = (m: Match, votes: Vote[], norm: NormMode | false = false): Map<string, MatchRating> => {
  const out = ratingsBeforeMvp(m, votes, norm)
  if (!out.size) return out
  const mvp = mvpPick(m, votes)
  for (const r of out.values()) {
    const extra = mvp && mvp.mvpVotes > 0 && mvp.playerId === r.playerId ? BONUS.mvp : 0
    r.rating = round1(Math.min(10, r.rating + extra))
  }
  return out
}

/** Maçın oyuncusu ve aldığı MVP oyu sayısı (0 = oylama yok, en yüksek puan) */
export const matchMvp = (m: Match, votes: Vote[]): (MatchRating & { mvpVotes: number }) | null => {
  const pick = mvpPick(m, votes)
  if (!pick) return null
  const r = matchRatings(m, votes).get(pick.playerId)
  return r ? { ...r, mvpVotes: pick.mvpVotes } : null
}

/**
 * Oyuncu özellikleri (0-99): sonuçları açılmış maçlarda aldığı oyların ortalaması ×10.
 * Kartta ve grafiklerde özellik profili olarak gösterilir; genel ratingi etkilemez.
 */
export const playerAttributes = (data: AppData, playerId: string): { attrs: Attributes; votes: number } | null => {
  const srv = serverAggregates()
  const entries = srv
    ? (srv.averages[playerId] ?? []).map((e) => ({ attrs: e.attrs, votes: e.votes }))
    : data.matches
        .filter((m) => participants(m).includes(playerId) && isRevealed(m, data.votes))
        .map((m) => data.votes.filter((v) => v.matchId === m.id && v.targetId === playerId))
        .filter((r) => r.length > 0)
        .map((r) => ({ attrs: Object.fromEntries(ATTR_KEYS.map((k) => [k, avg(r.map((v) => v.attrs[k]))])) as Attributes, votes: r.length }))
  if (!entries.length) return null
  const attrs = Object.fromEntries(ATTR_KEYS.map((k) => [k, Math.max(1, Math.min(99, Math.round(avg(entries.map((e) => e.attrs[k])) * 10)))])) as Attributes
  return { attrs, votes: entries.reduce((t, e) => t + e.votes, 0) }
}

export const overall = overallOf

export interface GeneralStep {
  match: Match
  /** Maç puanı (veritabanı modunda min-max normalize oylardan) */
  matchRating: number
  before: number
  after: number
}

/**
 * Genel rating: herkes GENERAL_START ile başlar, sonuçları açılan her maçta
 * yeni = eski + GENERAL_WEIGHT × (maç puanı − eski). Maç puanı min-max normalize (M) ve bonuslu.
 */
export const generalRating = (data: AppData, playerId: string): { current: number; steps: GeneralStep[] } => {
  const matches = data.matches
    .filter((m) => m.status === 'finished' && participants(m).includes(playerId))
    .sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1))
  let r = GENERAL_START
  const steps: GeneralStep[] = []
  for (const m of matches) {
    const mr = matchRatings(m, data.votes).get(playerId)?.rating
    if (mr == null) continue
    const after = nextGeneral(r, mr)
    steps.push({ match: m, matchRating: mr, before: r, after })
    r = after
  }
  return { current: r, steps }
}

export interface PlayerSummary {
  player: Player
  matches: number
  wins: number
  draws: number
  losses: number
  goals: number
  assists: number
  mvps: number
  avgRating: number | null
  /** Genel rating (1-10); herkes 7,2 ile başlar */
  general: number
  /** Genel ratingi değiştiren maç sayısı */
  generalMatches: number
  attrs: Attributes | null
  /** Özellikleri oluşturan oy sayısı */
  attrVotes: number
  form: { match: Match; rating: number | null; result: 'G' | 'B' | 'M' }[]
}

export const playerSummary = (data: AppData, player: Player): PlayerSummary => {
  const finished = data.matches
    .filter((m) => m.status === 'finished' && participants(m).includes(player.id))
    .sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1))
  let wins = 0, draws = 0, losses = 0, mvps = 0
  const ratings: number[] = []
  const form: PlayerSummary['form'] = []
  for (const m of finished) {
    const s = score(m)
    const side = sideOf(m, player.id)!
    const mine = side === 'A' ? s.a : s.b
    const theirs = side === 'A' ? s.b : s.a
    const result = mine > theirs ? 'G' : mine === theirs ? 'B' : 'M'
    if (result === 'G') wins++
    else if (result === 'B') draws++
    else losses++
    const r = matchRatings(m, data.votes).get(player.id)?.rating ?? null
    if (r != null) ratings.push(r)
    if (matchMvp(m, data.votes)?.playerId === player.id) mvps++
    form.push({ match: m, rating: r, result })
  }
  const approved = finished.filter((m) => !m.goalsPending)
  const goals = approved.flatMap((m) => m.goals).filter((g) => g.scorerId === player.id).length
  const assists = approved.flatMap((m) => m.goals).filter((g) => g.assistId === player.id).length
  const pa = playerAttributes(data, player.id)
  const g = generalRating(data, player.id)
  return {
    player,
    matches: finished.length,
    wins, draws, losses, goals, assists, mvps,
    avgRating: ratings.length ? round1(avg(ratings)) : null,
    general: g.current,
    generalMatches: g.steps.length,
    attrs: pa?.attrs ?? null,
    attrVotes: pa?.votes ?? 0,
    form,
  }
}

/**
 * Dengeli takım kurma: oyuncuları güce göre sıralayıp yılan (snake) usulü dağıtır,
 * sonra her takımda kaleciyi ilk slota, diğerlerini mevkiye göre dizer.
 */
export const balanceTeams = (data: AppData, ids: string[], perSide: number) => {
  const strength = (id: string) => {
    const s = playerSummary(data, data.players.find((p) => p.id === id)!)
    return s.general
  }
  const sorted = [...ids].sort((a, b) => strength(b) - strength(a))
  const A: string[] = [], B: string[] = []
  sorted.forEach((id, i) => {
    const pick = i % 4 === 0 || i % 4 === 3 ? A : B
    const other = pick === A ? B : A
    ;(pick.length < perSide ? pick : other).push(id)
  })
  const order = { KL: 0, SAV: 1, OS: 2, ATK: 3 } as const
  const arrange = (team: string[]) => {
    const ps = team.map((id) => data.players.find((p) => p.id === id)!)
    ps.sort((a, b) => order[a.position] - order[b.position])
    const slots: (string | null)[] = ps.map((p) => p.id)
    while (slots.length < perSide) slots.push(null)
    return slots
  }
  return { a: arrange(A), b: arrange(B) }
}
