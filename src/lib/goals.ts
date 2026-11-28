import type { Goal, GoalClaim, Match, TeamSide } from '../types'
import { uid } from './utils'

/**
 * Gol / asist bildirimi.
 * - Maç bitince yönetici sadece skoru girer: her gol "sahibi belirsiz" (scorerId: null) olarak tutulur.
 * - Oynayanlar kendi gol ve asist sayısını bildirir (GoalClaim).
 * - Yönetici bildirimleri skorla karşılaştırıp onaylayınca goller oyunculara dağıtılır.
 */

export type Tally = { goals: number; assists: number }

const teamSlots = (m: Match, side: TeamSide) => (side === 'A' ? m.teamA : m.teamB).slots.filter((s): s is string => !!s)

/** Skoru değiştirir; var olan golcü bilgilerini korur, önce sahibi belirsiz golleri siler */
export const goalsForScore = (goals: Goal[], a: number, b: number): Goal[] => {
  const fit = (side: TeamSide, n: number) => {
    let list = goals.filter((g) => g.team === side)
    while (list.length > n) {
      const i = list.map((g) => g.scorerId).lastIndexOf(null)
      list = list.filter((_, j) => j !== (i === -1 ? list.length - 1 : i))
    }
    while (list.length < n) list = [...list, { id: uid(), team: side, scorerId: null, assistId: null }]
    return list
  }
  return [...fit('A', a), ...fit('B', b)]
}

/** Maçtaki onaylı gol / asist sayıları (onay bekliyorsa boş) */
export const tallyFromGoals = (m: Match): Map<string, Tally> => {
  const out = new Map<string, Tally>()
  const add = (id: string | null, k: keyof Tally) => {
    if (!id) return
    const t = out.get(id) ?? { goals: 0, assists: 0 }
    t[k]++
    out.set(id, t)
  }
  for (const g of m.goals) {
    add(g.scorerId, 'goals')
    add(g.assistId, 'assists')
  }
  return out
}

/** Onaylanmamış maçta golcüler gizlidir */
export const visibleGoals = (m: Match): Goal[] => (m.goalsPending ? m.goals.map((g) => ({ ...g, scorerId: null, assistId: null })) : m.goals)

export interface TeamCheck {
  side: TeamSide
  score: number
  goals: number
  assists: number
  /** Kimseye yazılmayan gol (kendi kalesine / bilinmiyor) */
  unassigned: number
  /** Bildirilen gol skordan fazla */
  tooManyGoals: boolean
  /** Asist toplamı golden fazla */
  tooManyAssists: boolean
}

/** Takım takım bildirilen toplamları skorla karşılaştırır */
export const checkTeams = (m: Match, values: Record<string, Tally>): TeamCheck[] =>
  (['A', 'B'] as const).map((side) => {
    const score = m.goals.filter((g) => g.team === side).length
    const ids = teamSlots(m, side)
    const goals = ids.reduce((s, id) => s + (values[id]?.goals ?? 0), 0)
    const assists = ids.reduce((s, id) => s + (values[id]?.assists ?? 0), 0)
    return { side, score, goals, assists, unassigned: Math.max(0, score - goals), tooManyGoals: goals > score, tooManyAssists: assists > score }
  })

/** Onaylanan sayılardan gol listesini kurar. Asistler golcüden farklı birine yazılmaya çalışılır. */
export const buildGoals = (m: Match, values: Record<string, Tally>): Goal[] => {
  const out: Goal[] = []
  for (const side of ['A', 'B'] as const) {
    const ids = teamSlots(m, side)
    const score = m.goals.filter((g) => g.team === side).length
    const list: Goal[] = []
    for (const id of ids) for (let i = 0; i < (values[id]?.goals ?? 0) && list.length < score; i++) list.push({ id: uid(), team: side, scorerId: id, assistId: null })
    while (list.length < score) list.push({ id: uid(), team: side, scorerId: null, assistId: null })
    for (const id of ids) {
      for (let i = 0; i < (values[id]?.assists ?? 0); i++) {
        const g = list.find((x) => !x.assistId && x.scorerId !== id) ?? list.find((x) => !x.assistId && !x.scorerId)
        if (g) g.assistId = id
      }
    }
    out.push(...list)
  }
  return out
}

/** Onay ekranının başlangıç değerleri: bildirim varsa o, yoksa şu anki onaylı sayılar */
export const initialValues = (m: Match, claims: GoalClaim[]): Record<string, Tally> => {
  const current = tallyFromGoals(m)
  const out: Record<string, Tally> = {}
  for (const side of ['A', 'B'] as const)
    for (const id of teamSlots(m, side)) {
      const c = claims.find((x) => x.matchId === m.id && x.playerId === id)
      out[id] = c ? { goals: c.goals, assists: c.assists } : m.goalsPending ? { goals: 0, assists: 0 } : (current.get(id) ?? { goals: 0, assists: 0 })
    }
  return out
}
