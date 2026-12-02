import { useEffect, useRef } from 'react'
import { FIELD, RADIUS, TICK_HZ, type Phase, type Side } from '../../lib/arena/physics'

export const SIDE_COLOR: Record<Side, string> = { A: '#ef4444', B: '#3b82f6' }
export const SIDE_NAME: Record<Side, string> = { A: 'Kırmızı', B: 'Mavi' }

export interface FramePlayer {
  id: string
  x: number
  y: number
  kicking: boolean
  side: Side
  number: number
  name: string
  me: boolean
}

/** Bir karede çizilecek her şey */
export interface Frame {
  ball: { x: number; y: number }
  players: FramePlayer[]
  score: [number, number]
  timeLeft: number
  overtime: boolean
  phase: Phase
  phaseT: number
  lastGoal: Side | null
}

const W = 2 * (FIELD.hw + FIELD.margin)
const H = 2 * (FIELD.hh + FIELD.margin)

const clock = (ticks: number) => {
  const s = Math.ceil(ticks / TICK_HZ)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function draw(ctx: CanvasRenderingContext2D, f: Frame) {
  const { hw, hh, goalHalf, goalDepth, centerR } = FIELD
  ctx.save()
  ctx.translate(W / 2, H / 2)

  // Çim: dikey şeritler (grup kapağındaki desen)
  ctx.fillStyle = '#15803d'
  ctx.fillRect(-W / 2, -H / 2, W, H)
  ctx.fillStyle = '#16a34a'
  const stripe = (2 * hw) / 10
  for (let i = 0; i < 10; i += 2) ctx.fillRect(-hw + i * stripe, -hh, stripe, 2 * hh)

  // Çizgiler
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'
  ctx.lineWidth = 3
  ctx.strokeRect(-hw, -hh, 2 * hw, 2 * hh)
  ctx.beginPath()
  ctx.moveTo(0, -hh)
  ctx.lineTo(0, hh)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(0, 0, centerR, 0, Math.PI * 2)
  ctx.stroke()
  // Ceza yayları
  for (const dir of [-1, 1]) {
    ctx.beginPath()
    ctx.arc(dir * hw, 0, 110, dir < 0 ? -Math.PI / 2 : Math.PI / 2, dir < 0 ? Math.PI / 2 : (3 * Math.PI) / 2)
    ctx.stroke()
  }

  // Kaleler: ağ ve direkler
  for (const dir of [-1, 1] as const) {
    const x0 = dir < 0 ? -hw - goalDepth : hw
    ctx.fillStyle = 'rgba(255,255,255,0.18)'
    ctx.fillRect(x0, -goalHalf, goalDepth, 2 * goalHalf)
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'
    ctx.lineWidth = 1
    for (let y = -goalHalf + 8; y < goalHalf; y += 8) {
      ctx.beginPath()
      ctx.moveTo(x0, y)
      ctx.lineTo(x0 + goalDepth, y)
      ctx.stroke()
    }
    ctx.strokeStyle = '#f8fafc'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(dir * hw, -goalHalf)
    ctx.lineTo(dir * (hw + goalDepth), -goalHalf)
    ctx.lineTo(dir * (hw + goalDepth), goalHalf)
    ctx.lineTo(dir * hw, goalHalf)
    ctx.stroke()
    ctx.fillStyle = '#f8fafc'
    for (const y of [-goalHalf, goalHalf]) {
      ctx.beginPath()
      ctx.arc(dir * hw, y, RADIUS.post + 1, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // Oyuncular
  const r = RADIUS.player
  for (const p of f.players) {
    if (p.me) {
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(p.x, p.y, r + 7, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.fillStyle = SIDE_COLOR[p.side]
    ctx.beginPath()
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = p.kicking ? '#ffffff' : 'rgba(15,23,42,0.85)'
    ctx.lineWidth = p.kicking ? 3.5 : 2
    ctx.stroke()
    ctx.fillStyle = '#fff'
    ctx.font = 'bold 13px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(p.number), p.x, p.y + 0.5)
    ctx.font = '600 11px system-ui, sans-serif'
    ctx.fillStyle = 'rgba(255,255,255,0.9)'
    ctx.fillText(p.name, p.x, p.y + r + 10)
  }

  // Top
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = '#0f172a'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(f.ball.x, f.ball.y, RADIUS.ball, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()

  // Skor tabelası (üst kenar)
  const label = `${f.score[0]}  –  ${f.score[1]}`
  const time = f.overtime ? 'UZATMA' : clock(f.timeLeft)
  ctx.fillStyle = 'rgba(15,23,42,0.75)'
  roundRect(ctx, -110, -H / 2 + 5, 220, 26, 13)
  ctx.fill()
  ctx.fillStyle = SIDE_COLOR.A
  ctx.beginPath()
  ctx.arc(-96, -H / 2 + 18, 6, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = SIDE_COLOR.B
  ctx.beginPath()
  ctx.arc(-14, -H / 2 + 18, 6, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.font = 'bold 15px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(label, -55, -H / 2 + 19)
  ctx.font = '600 14px ui-monospace, monospace'
  ctx.fillText(time, 55, -H / 2 + 19)

  // Gol yazısı
  if (f.phase === 'goal' && f.lastGoal) {
    const a = Math.min(1, f.phaseT / 15)
    ctx.globalAlpha = a
    ctx.font = '900 64px system-ui, sans-serif'
    ctx.fillStyle = SIDE_COLOR[f.lastGoal]
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 6
    ctx.strokeText('GOL!', 0, 0)
    ctx.fillText('GOL!', 0, 0)
    ctx.globalAlpha = 1
  }
  ctx.restore()
}

const roundRect = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** Sahayı bulunduğu alana sığdırarak her karede yeniden çizer */
export default function ArenaCanvas({ getFrame }: { getFrame: () => Frame | null }) {
  const box = useRef<HTMLDivElement>(null)
  const cv = useRef<HTMLCanvasElement>(null)
  const frameFn = useRef(getFrame)
  frameFn.current = getFrame

  useEffect(() => {
    const el = box.current
    const canvas = cv.current
    if (!el || !canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    let scale = 1
    const fit = () => {
      const dpr = window.devicePixelRatio || 1
      scale = Math.min(el.clientWidth / W, el.clientHeight / H)
      canvas.style.width = `${W * scale}px`
      canvas.style.height = `${H * scale}px`
      canvas.width = Math.round(W * scale * dpr)
      canvas.height = Math.round(H * scale * dpr)
      ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0)
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    let raf = 0
    const loop = () => {
      const f = frameFn.current()
      if (f) draw(ctx, f)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [])

  return (
    <div ref={box} className="grid h-full w-full place-items-center overflow-hidden">
      <canvas ref={cv} className="rounded-lg shadow-2xl" />
    </div>
  )
}
