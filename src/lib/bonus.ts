import type { Match, Position, TeamSide } from '../types'

/**
 * Maç bonusu: oylardan gelen maç puanına eklenir (kart puanını etkilemez).
 * - Gol / asist: mevkiye göre sabit ağırlık (FPL'deki gibi). Az gollü maçta çarpanla artar.
 * - Gol yememe: sadece kaleci ve defans; yenen gole göre kademeli.
 * - Sadece yöneticinin onayladığı gol ve asistler sayılır.
 */
export const BONUS = {
  goal: { KL: 0.25, SAV: 0.15, OS: 0.12, ATK: 0.1 } as Record<Position, number>,
  assist: 0.07,
  /** Normal maçta gol/asist bonusu en fazla */
  attackCap: 0.4,
  /** Toplam gol bundan azsa az gollü maç çarpanı uygulanır */
  lowScoreBelow: 7,
  /** 1 gollü maçtaki (1–0) çarpan; eşiğe doğru doğrusal olarak 1'e iner */
  lowScorePeak: 6,
  /** Takımın yediği gol: 0, 1, 2, 3 → kaleci bonusu */
  cleanSheet: [0.35, 0.28, 0.2, 0.12],
  /** Kazanan takım, yediği gol attığının şu oranından azsa (çok gollü maçta baskın savunma) */
  dominance: [
    { ratio: 0.25, value: 0.12 },
    { ratio: 0.5, value: 0.06 },
  ],
  /** Gol yememe bonusunda mevki oranı */
  defenseShare: { KL: 1, SAV: 0.8, OS: 0, ATK: 0 } as Record<Position, number>,
  /** Bir maçta toplam bonus en fazla (gol/asist + gol yememe) */
  total: 1,
  /** Maçın oyuncusu seçilene ekstra (yukarıdaki sınırdan ayrı) */
  mvp: 0.5,
}

/** Az gollü maç çarpanı: 1 golde ×6, 7 golde ×1 (arası doğrusal) */
export const lowScoreMultiplier = (totalGoals: number) => {
  const { lowScoreBelow: t, lowScorePeak: p } = BONUS
  if (totalGoals <= 0 || totalGoals >= t) return 1
  return 1 + ((p - 1) * (t - totalGoals)) / (t - 1)
}

export const attackBonus = (position: Position, goals: number, assists: number, totalGoals: number) => {
  const m = lowScoreMultiplier(totalGoals)
  const cap = Math.min(BONUS.total, BONUS.attackCap * m)
  return Math.min(cap, (goals * BONUS.goal[position] + assists * BONUS.assist) * m)
}

export const defenseBonus = (position: Position, scored: number, conceded: number) => {
  const share = BONUS.defenseShare[position]
  if (!share) return 0
  let v = conceded < BONUS.cleanSheet.length ? BONUS.cleanSheet[conceded] : 0
  if (scored > conceded && scored > 0) {
    const d = BONUS.dominance.find((x) => conceded / scored <= x.ratio)
    if (d) v = Math.max(v, d.value)
  }
  return v * share
}

export const bonusTotal = (position: Position, scored: number, conceded: number, goals: number, assists: number) =>
  Math.min(BONUS.total, attackBonus(position, goals, assists, scored + conceded) + defenseBonus(position, scored, conceded))

/** Oyuncunun bu maçtaki bonusu (onaylanmamış gol/asistler sayılmaz) */
export const matchBonus = (m: Match, playerId: string, position: Position | undefined) => {
  if (!position || m.status !== 'finished') return 0
  const side: TeamSide | null = m.teamA.slots.includes(playerId) ? 'A' : m.teamB.slots.includes(playerId) ? 'B' : null
  if (!side) return 0
  const scored = m.goals.filter((g) => g.team === side).length
  const conceded = m.goals.length - scored
  const approved = !m.goalsPending
  const goals = approved ? m.goals.filter((g) => g.scorerId === playerId).length : 0
  const assists = approved ? m.goals.filter((g) => g.assistId === playerId).length : 0
  return bonusTotal(position, scored, conceded, goals, assists)
}
