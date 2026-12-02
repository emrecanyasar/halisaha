/**
 * Halısaha Arena fiziği: tepeden bakış, dairesel oyuncular ve top.
 * Saf fonksiyonlar; React ve ağdan bağımsız. Birimler piksel / tik (60 tik = 1 sn).
 * Koordinat merkezi orta nokta: x sağa (B kalesi), y aşağı.
 */

export type Side = 'A' | 'B'

/** Saha ölçüleri */
export const FIELD = {
  /** Çizgiler arası yarı genişlik / yarı yükseklik */
  hw: 420,
  hh: 200,
  /** Kale ağzının yarı genişliği ve derinliği */
  goalHalf: 64,
  goalDepth: 34,
  /** Oyuncuların çizgi dışına çıkabileceği pay */
  margin: 36,
  centerR: 72,
} as const

export const TICK_HZ = 60
const PLAYER_R = 15
const BALL_R = 10
const POST_R = 5
const PLAYER_ACCEL = 0.11
const PLAYER_ACCEL_KICKING = 0.075
const PLAYER_DAMP = 0.955
const BALL_DAMP = 0.988
const KICK_POWER = 5.2
const KICK_RANGE = 4
const KICK_COOLDOWN = 12
const BOUNCE_BALL = 0.5
const BOUNCE_PLAYER = 0.5
const PLAYER_MASS = 2
const BALL_MASS = 1
/** Gol sonrası santraya kadar bekleme (tik) */
const GOAL_PAUSE = 150

export const RADIUS = { player: PLAYER_R, ball: BALL_R, post: POST_R } as const

export interface Input {
  /** Yön, -1..1 (normalize edilmemiş olabilir) */
  dx: number
  dy: number
  kick: boolean
}

export interface PlayerState {
  id: string
  side: Side
  x: number
  y: number
  vx: number
  vy: number
  kicking: boolean
  cd: number
}

export interface Settings {
  /** Maç süresi (dakika) */
  minutes: number
  /** Bu sayıya ulaşan kazanır; 0 = sınır yok */
  scoreLimit: number
}

export type Phase = 'play' | 'goal' | 'over'

export interface GameState {
  tick: number
  phase: Phase
  /** Mevcut evrede geçen tik */
  phaseT: number
  score: { A: number; B: number }
  /** Kalan süre (tik); uzatmada 0 kalır */
  timeLeft: number
  overtime: boolean
  lastGoal: Side | null
  ball: { x: number; y: number; vx: number; vy: number }
  players: PlayerState[]
  settings: Settings
}

const ZERO_INPUT: Input = { dx: 0, dy: 0, kick: false }

/** Takımın santra dizilişi: kendi yarısında, ortadan geriye doğru */
const spawn = (side: Side, index: number, count: number) => {
  const dir = side === 'A' ? -1 : 1
  const rows = [
    [[0.45, 0]],
    [[0.45, -0.35], [0.45, 0.35]],
    [[0.3, 0], [0.6, -0.45], [0.6, 0.45]],
    [[0.3, -0.3], [0.3, 0.3], [0.65, -0.5], [0.65, 0.5]],
    [[0.25, 0], [0.45, -0.55], [0.45, 0.55], [0.7, -0.25], [0.7, 0.25]],
  ]
  const layout = rows[Math.min(count, rows.length) - 1] ?? rows[0]!
  const slot = layout[index % layout.length]!
  const extra = Math.floor(index / layout.length) * 0.12
  return { x: dir * FIELD.hw * Math.min(0.9, slot[0] + extra), y: FIELD.hh * slot[1] }
}

const resetPositions = (s: GameState) => {
  s.ball = { x: 0, y: 0, vx: 0, vy: 0 }
  for (const side of ['A', 'B'] as const) {
    const team = s.players.filter((p) => p.side === side)
    team.forEach((p, i) => {
      const pos = spawn(side, i, team.length)
      Object.assign(p, pos, { vx: 0, vy: 0, kicking: false, cd: 0 })
    })
  }
}

export function createGame(roster: { id: string; side: Side }[], settings: Settings): GameState {
  const s: GameState = {
    tick: 0,
    phase: 'play',
    phaseT: 0,
    score: { A: 0, B: 0 },
    timeLeft: Math.round(settings.minutes * 60 * TICK_HZ),
    overtime: false,
    lastGoal: null,
    ball: { x: 0, y: 0, vx: 0, vy: 0 },
    players: roster.map((r) => ({ id: r.id, side: r.side, x: 0, y: 0, vx: 0, vy: 0, kicking: false, cd: 0 })),
    settings,
  }
  resetPositions(s)
  return s
}

/** Maç sırasında ayrılan oyuncuyu çıkarır */
export const removePlayer = (s: GameState, id: string) => {
  s.players = s.players.filter((p) => p.id !== id)
}

type Body = { x: number; y: number; vx: number; vy: number }

/** İki diskin çarpışması: iç içe geçmeyi kütleye göre ayırır, hızlara itki uygular */
const collide = (a: Body, ra: number, ma: number, b: Body, rb: number, mb: number, bounce: number) => {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const d2 = dx * dx + dy * dy
  const min = ra + rb
  if (d2 >= min * min || d2 === 0) return
  const d = Math.sqrt(d2)
  const nx = dx / d
  const ny = dy / d
  const ia = 1 / ma
  const ib = 1 / mb
  const overlap = min - d
  const k = overlap / (ia + ib)
  a.x -= nx * k * ia
  a.y -= ny * k * ia
  b.x += nx * k * ib
  b.y += ny * k * ib
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
  if (rel >= 0) return
  const j = (-(1 + bounce) * rel) / (ia + ib)
  a.vx -= nx * j * ia
  a.vy -= ny * j * ia
  b.vx += nx * j * ib
  b.vy += ny * j * ib
}

/** Sabit direk (sonsuz kütle) ile çarpışma */
const collideStatic = (b: Body, rb: number, px: number, py: number, pr: number, bounce: number) => {
  const dx = b.x - px
  const dy = b.y - py
  const d2 = dx * dx + dy * dy
  const min = rb + pr
  if (d2 >= min * min || d2 === 0) return
  const d = Math.sqrt(d2)
  const nx = dx / d
  const ny = dy / d
  b.x = px + nx * min
  b.y = py + ny * min
  const rel = b.vx * nx + b.vy * ny
  if (rel < 0) {
    b.vx -= (1 + bounce) * rel * nx
    b.vy -= (1 + bounce) * rel * ny
  }
}

const POSTS = [
  [-FIELD.hw, -FIELD.goalHalf],
  [-FIELD.hw, FIELD.goalHalf],
  [FIELD.hw, -FIELD.goalHalf],
  [FIELD.hw, FIELD.goalHalf],
] as const

/** Top sınırları: kale ağzı dışında çizgilerden seker; kalenin içinde ağlardan seker */
const ballWalls = (b: Body) => {
  const { hw, hh, goalHalf, goalDepth } = FIELD
  const r = BALL_R
  if (b.y < -hh + r) { b.y = -hh + r; b.vy = Math.abs(b.vy) * BOUNCE_BALL }
  if (b.y > hh - r) { b.y = hh - r; b.vy = -Math.abs(b.vy) * BOUNCE_BALL }
  const inMouth = Math.abs(b.y) < goalHalf
  for (const dir of [-1, 1] as const) {
    const line = dir * hw
    const beyond = dir * b.x > hw - r
    if (!beyond) continue
    if (!inMouth) {
      // Kale ağzının dışında: çizgiden sek
      b.x = line - dir * r
      b.vx = -dir * Math.abs(b.vx) * BOUNCE_BALL
    } else if (dir * b.x > hw) {
      // Kalenin içinde: arka ağ ve yan ağlar
      if (dir * b.x > hw + goalDepth - r) { b.x = dir * (hw + goalDepth - r); b.vx = -dir * Math.abs(b.vx) * 0.3 }
      if (b.y < -goalHalf + r) { b.y = -goalHalf + r; b.vy = Math.abs(b.vy) * 0.3 }
      if (b.y > goalHalf - r) { b.y = goalHalf - r; b.vy = -Math.abs(b.vy) * 0.3 }
    }
  }
}

const playerWalls = (p: Body) => {
  const mx = FIELD.hw + FIELD.margin - PLAYER_R
  const my = FIELD.hh + FIELD.margin - PLAYER_R
  if (p.x < -mx) { p.x = -mx; p.vx = 0 }
  if (p.x > mx) { p.x = mx; p.vx = 0 }
  if (p.y < -my) { p.y = -my; p.vy = 0 }
  if (p.y > my) { p.y = my; p.vy = 0 }
  // Kale kutusu oyuncular için katı: kaleye girilmez
  const { hw, goalHalf, goalDepth } = FIELD
  for (const dir of [-1, 1] as const) {
    const x0 = dir < 0 ? -hw - goalDepth : hw
    const cx = Math.max(x0, Math.min(x0 + goalDepth, p.x))
    const cy = Math.max(-goalHalf, Math.min(goalHalf, p.y))
    const dx = p.x - cx
    const dy = p.y - cy
    const d = Math.hypot(dx, dy)
    if (d >= PLAYER_R) continue
    if (d === 0) {
      // Merkez kutunun içinde: sahaya doğru çıkar
      p.x = dir * (hw - PLAYER_R)
      p.vx = 0
      continue
    }
    const nx = dx / d
    const ny = dy / d
    p.x = cx + nx * PLAYER_R
    p.y = cy + ny * PLAYER_R
    const rel = p.vx * nx + p.vy * ny
    if (rel < 0) { p.vx -= rel * nx; p.vy -= rel * ny }
  }
}

/** Oyunu bir tik ilerletir (durumu yerinde değiştirir) */
export function step(s: GameState, inputs: Map<string, Input>): void {
  s.tick++
  s.phaseT++
  if (s.phase === 'over') return
  if (s.phase === 'goal') {
    // Gol sonrası top ağda yavaşlar, sonra santra
    if (s.phaseT >= GOAL_PAUSE) {
      if (isFinished(s)) {
        s.phase = 'over'
      } else {
        resetPositions(s)
        s.phase = 'play'
      }
      s.phaseT = 0
      return
    }
  }

  // Oyuncu hareketi ve şut
  for (const p of s.players) {
    const inp = inputs.get(p.id) ?? ZERO_INPUT
    let dx = inp.dx
    let dy = inp.dy
    const len = Math.hypot(dx, dy)
    if (len > 1) { dx /= len; dy /= len }
    const acc = inp.kick ? PLAYER_ACCEL_KICKING : PLAYER_ACCEL
    p.vx = (p.vx + dx * acc) * PLAYER_DAMP
    p.vy = (p.vy + dy * acc) * PLAYER_DAMP
    p.kicking = inp.kick
    if (p.cd > 0) p.cd--
  }
  for (const p of s.players) { p.x += p.vx; p.y += p.vy }
  const b = s.ball
  b.vx *= BALL_DAMP
  b.vy *= BALL_DAMP
  b.x += b.vx
  b.y += b.vy

  // Çarpışmalar
  for (let i = 0; i < s.players.length; i++)
    for (let j = i + 1; j < s.players.length; j++) collide(s.players[i]!, PLAYER_R, PLAYER_MASS, s.players[j]!, PLAYER_R, PLAYER_MASS, BOUNCE_PLAYER)
  for (const p of s.players) collide(p, PLAYER_R, PLAYER_MASS, b, BALL_R, BALL_MASS, BOUNCE_BALL)
  for (const [px, py] of POSTS) {
    collideStatic(b, BALL_R, px, py, POST_R, BOUNCE_BALL)
    for (const p of s.players) collideStatic(p, PLAYER_R, px, py, POST_R, 0.2)
  }
  ballWalls(b)
  for (const p of s.players) playerWalls(p)

  // Şut: topa yeterince yakınsa ve tuş basılıysa
  for (const p of s.players) {
    if (!p.kicking || p.cd > 0) continue
    const dx = b.x - p.x
    const dy = b.y - p.y
    const d = Math.hypot(dx, dy)
    if (d - PLAYER_R - BALL_R > KICK_RANGE || d === 0) continue
    b.vx += (dx / d) * KICK_POWER
    b.vy += (dy / d) * KICK_POWER
    p.cd = KICK_COOLDOWN
  }

  if (s.phase !== 'play') return

  // Gol: top kale çizgisini tamamen geçti
  if (Math.abs(b.x) > FIELD.hw + BALL_R && Math.abs(b.y) < FIELD.goalHalf) {
    const scorer: Side = b.x > 0 ? 'A' : 'B'
    s.score[scorer]++
    s.lastGoal = scorer
    s.phase = 'goal'
    s.phaseT = 0
    return
  }

  // Süre
  if (s.timeLeft > 0) {
    s.timeLeft--
    if (s.timeLeft === 0) {
      if (s.score.A === s.score.B) s.overtime = true
      else { s.phase = 'over'; s.phaseT = 0 }
    }
  }
}

/** Gol sonrası maç bitti mi: gol sınırına ulaşıldı, uzatmada gol oldu ya da süre bitti */
const isFinished = (s: GameState) => {
  const lim = s.settings.scoreLimit
  if (lim > 0 && (s.score.A >= lim || s.score.B >= lim)) return true
  if (s.overtime) return true
  return s.timeLeft === 0 && s.score.A !== s.score.B
}

export const winner = (s: GameState): Side | null => (s.score.A > s.score.B ? 'A' : s.score.B > s.score.A ? 'B' : null)
