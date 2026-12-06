import type { AppData, Group, Match } from '../types'
import { isRevealed, participants, votingProgress } from './stats'

/**
 * Ana sayfa panelinin hesapları. Örnek (demo) gruplar sayılmaz; onların maçları yalnızca akışta görünür.
 */

/** Maçın başlangıç anı (yerel saat) */
export const matchStart = (m: Match) => new Date(`${m.date}T${m.time || '00:00'}`)

/** Başlamış ama henüz sonucu girilmemiş maç bu süre boyunca "sıradaki" sayılır */
const LIVE_WINDOW_MS = 3 * 60 * 60 * 1000

/** Üye olunan gerçek (örnek olmayan) gruplar */
export const realGroups = (d: AppData): Group[] =>
  d.currentUserId ? d.groups.filter((g) => !g.demo && g.memberIds.includes(d.currentUserId!)) : []

const myMatches = (d: AppData) => {
  const ids = new Set(realGroups(d).map((g) => g.id))
  return d.matches.filter((m) => ids.has(m.groupId))
}

const upcomingMine = (d: AppData, now: number) =>
  myMatches(d)
    .filter((m) => m.status === 'planned' && matchStart(m).getTime() + LIVE_WINDOW_MS > now)
    .sort((a, b) => matchStart(a).getTime() - matchStart(b).getTime())

/** Gruplarımdaki en yakın planlı maç (başlamış olabilir) */
export const nextMatch = (d: AppData, now = Date.now()): Match | null => upcomingMine(d, now)[0] ?? null

/** Katılım özeti: kaç kişi geliyor, kaç kişi gerekiyor */
export const attendanceInfo = (m: Match) => {
  const att = m.attendance ?? {}
  const yes = Object.values(att).filter((v) => v === 'yes').length
  const need = m.playersPerSide * 2
  return { yes, need, missing: Math.max(0, need - yes) }
}

export type TaskKind = 'vote' | 'goals' | 'attendance' | 'approveGoals' | 'joinRequests'

export interface Task {
  kind: TaskKind
  title: string
  detail: string
  to: string
}

const vs = (m: Match) => `${m.teamA.name} – ${m.teamB.name}`

/** Kullanıcının yapması gerekenler, önem sırasıyla */
export const pendingTasks = (d: AppData, now = Date.now()): Task[] => {
  const me = d.currentUserId
  if (!me) return []
  const tasks: Task[] = []
  const mine = myMatches(d)
  const groups = realGroups(d)
  const adminOf = new Set(groups.filter((g) => g.adminIds.includes(me)).map((g) => g.id))

  for (const m of mine) {
    if (m.status !== 'finished' || !participants(m).includes(me)) continue
    if (!isRevealed(m, d.votes) && !votingProgress(m, d.votes, me).iVoted)
      tasks.push({ kind: 'vote', title: 'Oy ver', detail: vs(m), to: `/mac/${m.id}/oy` })
    if (m.goalsPending && !d.goalClaims.some((c) => c.matchId === m.id && c.playerId === me))
      tasks.push({ kind: 'goals', title: 'Gol / asistini bildir', detail: vs(m), to: `/mac/${m.id}` })
  }

  // Sıradaki maç kartında zaten soruluyor; diğer yaklaşan maçlar için hatırlat
  const [, ...later] = upcomingMine(d, now)
  for (const m of later) {
    if (!m.attendance?.[me]) tasks.push({ kind: 'attendance', title: 'Katılımını bildir', detail: `${vs(m)} · ${m.date.slice(8)}.${m.date.slice(5, 7)} ${m.time}`, to: `/mac/${m.id}` })
  }

  for (const m of mine) {
    if (adminOf.has(m.groupId) && m.status === 'finished' && m.goalsPending)
      tasks.push({ kind: 'approveGoals', title: 'Golleri onayla', detail: vs(m), to: `/mac/${m.id}` })
  }
  for (const g of groups) {
    if (!adminOf.has(g.id)) continue
    const n = d.joinRequests.filter((r) => r.groupId === g.id).length
    if (n) tasks.push({ kind: 'joinRequests', title: `${n} katılma isteği`, detail: g.name, to: `/grup/${g.id}?sekme=yonetim` })
  }
  return tasks
}

/** Gruplarımdaki ratingleri açıklanmış en son maç */
export const lastRevealedMatch = (d: AppData): Match | null =>
  myMatches(d)
    .filter((m) => isRevealed(m, d.votes))
    .sort((a, b) => matchStart(b).getTime() - matchStart(a).getTime())[0] ?? null
