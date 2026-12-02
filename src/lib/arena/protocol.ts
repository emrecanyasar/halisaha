import type { GameState, Phase, Settings, Side } from './physics'

/** Odadaki kişi. side 'S' = izleyici */
export interface Member {
  peerId: string
  playerId: string
  name: string
  number: number
  side: Side | 'S'
}

/** Ağ üzerinden giden sıkıştırılmış oyun durumu */
export interface Snapshot {
  tick: number
  phase: Phase
  phaseT: number
  score: [number, number]
  timeLeft: number
  overtime: boolean
  lastGoal: Side | null
  /** Top: x, y */
  b: [number, number]
  /** Oyuncular: peerId, x, y, şut basılı mı (1/0) */
  p: [string, number, number, number][]
}

/** Kurucu → katılımcı */
export type HostMsg =
  | { t: 'lobby'; members: Member[]; settings: Settings; playing: boolean }
  | { t: 's'; s: Snapshot }
  | { t: 'pong'; c: number }
  | { t: 'kicked'; reason: string }

/** Katılımcı → kurucu */
export type ClientMsg =
  | { t: 'hello'; playerId: string; name: string; number: number }
  | { t: 'i'; dx: number; dy: number; k: 0 | 1 }
  | { t: 'side'; side: Side | 'S' }
  | { t: 'ping'; c: number }

const r1 = (n: number) => Math.round(n * 10) / 10

export const toSnapshot = (s: GameState): Snapshot => ({
  tick: s.tick,
  phase: s.phase,
  phaseT: s.phaseT,
  score: [s.score.A, s.score.B],
  timeLeft: s.timeLeft,
  overtime: s.overtime,
  lastGoal: s.lastGoal,
  b: [r1(s.ball.x), r1(s.ball.y)],
  p: s.players.map((p) => [p.id, r1(p.x), r1(p.y), p.kicking ? 1 : 0]),
})
