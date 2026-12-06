import type { Match, Player, TeamSide } from '../types'
import { slotPos } from './pitch'
import { shareOrDownloadPng } from './lineupImage'
import { fmtGeneral, fmtMatch } from './utils'

/**
 * Maç sayfasındaki kadroyu (stadyum gecesi teması) paylaşılabilir PNG olarak çizer:
 * üstte ışıklı tabela (takımlar, ortalamalar, saat/tarih/saha ya da skor), altında yatay saha; sol takım solda.
 * Arka planı silinmiş oyuncu fotoğrafları yüklenebilirse forma yerine çizilir.
 */
export interface MatchImageInput {
  match: Match
  players: Map<string, Player>
  /** Oyuncu başına gösterilecek puan (maç önü genel rating, maç sonu maç puanı) */
  ratings: Map<string, number>
  dayLabel: string
  ratingColor: (r: number) => string
}

const textColorOn = (hex: string) => {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h, 16)
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
  return lum > 0.6 ? '#111827' : '#ffffff'
}
const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toLocaleUpperCase('tr')).join('')
const fitText = (ctx: CanvasRenderingContext2D, text: string, max: number) => {
  if (ctx.measureText(text).width <= max) return text
  let t = text
  while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1)
  return t + '…'
}
const loadImg = (src: string) =>
  new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
const isPng = (u?: string) => !!u && (u.startsWith('data:image/png') || /\.png(\?|$)/.test(u))
const JERSEY = 'M20 3 L8 8 L1 22 L10 27 L13 21 L13 54 L47 54 L47 21 L50 27 L59 22 L52 8 L40 3 C37 9 23 9 20 3 Z'

export async function renderMatchPng({ match, players, ratings, dayLabel, ratingColor }: MatchImageInput): Promise<Blob> {
  const CW = 1600, CH = 1000
  const canvas = document.createElement('canvas')
  canvas.width = CW
  canvas.height = CH
  const ctx = canvas.getContext('2d')!
  const font = (w: number, px: number, cond = false) =>
    `${w} ${px}px ${cond ? '"Oswald", "Arial Narrow", ' : ''}system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`
  const finished = match.status === 'finished'

  // Gece stadyumu zemini, tribün ve ışıklar
  const bg = ctx.createRadialGradient(CW / 2, 0, 40, CW / 2, 0, CW * 0.8)
  bg.addColorStop(0, '#1e3a8a')
  bg.addColorStop(0.55, '#0b1530')
  bg.addColorStop(1, '#050a18')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, CW, CH)
  ctx.fillStyle = 'rgba(255,255,255,.05)'
  for (let x = 0; x < CW; x += 9) ctx.fillRect(x, 0, 3, 230)
  for (const lx of [CW * 0.1, CW * 0.9]) {
    const g = ctx.createRadialGradient(lx, 0, 4, lx, 0, 260)
    g.addColorStop(0, 'rgba(255,255,240,.55)')
    g.addColorStop(1, 'rgba(255,255,240,0)')
    ctx.fillStyle = g
    ctx.fillRect(lx - 260, 0, 520, 260)
  }

  // Işıklı tabela: renk · takım · ortalama | bilgi | ortalama · takım · renk
  const ids = (side: TeamSide) => (side === 'A' ? match.teamA : match.teamB).slots.filter((s): s is string => !!s)
  const avg = (side: TeamSide) => {
    const v = ids(side).map((id) => ratings.get(id)).filter((x): x is number => x != null)
    if (!v.length) return ''
    const m = v.reduce((a, b) => a + b, 0) / v.length
    return match.status === 'finished' ? fmtMatch(m) : fmtGeneral(m)
  }
  const bw = 1040, bh = 130, bx = (CW - bw) / 2, by = 30
  ctx.fillStyle = '#070d19'
  ctx.strokeStyle = 'rgba(255,255,255,.14)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.roundRect(bx, by, bw, bh, 18)
  ctx.fill()
  ctx.stroke()
  ctx.textBaseline = 'middle'
  const teamCell = (side: TeamSide, right: boolean) => {
    const team = side === 'A' ? match.teamA : match.teamB
    const cy = by + bh / 2
    ctx.font = font(700, 40, true)
    const name = fitText(ctx, team.name.toLocaleUpperCase('tr'), 250)
    const nw = ctx.measureText(name).width
    const a = avg(side)
    ctx.font = font(800, 24)
    const aw = a ? ctx.measureText(a).width + 22 : 0
    const total = 30 + 14 + nw + (a ? 14 + aw : 0)
    let x = right ? bx + bw - 30 - total : bx + 30
    const swatch = () => {
      ctx.fillStyle = team.color
      ctx.strokeStyle = 'rgba(255,255,255,.4)'
      ctx.beginPath()
      ctx.roundRect(x, cy - 15, 30, 30, 6)
      ctx.fill()
      ctx.stroke()
      x += 30 + 14
    }
    const nameDraw = () => {
      ctx.font = font(700, 40, true)
      ctx.fillStyle = '#fff'
      ctx.textAlign = 'left'
      ctx.fillText(name, x, cy + 2)
      x += nw + 14
    }
    const avgDraw = () => {
      if (!a) return
      ctx.fillStyle = 'rgba(255,255,255,.16)'
      ctx.beginPath()
      ctx.roundRect(x, cy - 18, aw, 36, 18)
      ctx.fill()
      ctx.font = font(800, 24)
      ctx.fillStyle = '#fff'
      ctx.textAlign = 'center'
      ctx.fillText(a, x + aw / 2, cy + 1)
      x += aw + 14
    }
    if (right) {
      avgDraw()
      nameDraw()
      swatch()
    } else {
      swatch()
      nameDraw()
      avgDraw()
    }
  }
  teamCell('A', false)
  teamCell('B', true)
  ctx.textAlign = 'center'
  const scoreA = match.goals.filter((g) => g.team === 'A').length
  if (finished) {
    ctx.font = font(500, 64, true)
    ctx.fillStyle = '#fde68a'
    ctx.fillText(`${scoreA} – ${match.goals.length - scoreA}`, CW / 2, by + 52)
    ctx.font = font(600, 18)
    ctx.fillStyle = 'rgba(255,255,255,.7)'
    ctx.fillText(`MAÇ SONU · ${dayLabel.toLocaleUpperCase('tr')}`, CW / 2, by + 104)
  } else {
    ctx.font = font(500, 52, true)
    ctx.fillStyle = '#a7f3d0'
    ctx.fillText(match.time, CW / 2, by + 46)
    ctx.font = font(600, 18)
    ctx.fillStyle = 'rgba(255,255,255,.7)'
    ctx.fillText(`${dayLabel} · ${match.playersPerSide}v${match.playersPerSide}`.toLocaleUpperCase('tr'), CW / 2, by + 88)
    if (match.venue) ctx.fillText(fitText(ctx, match.venue.toLocaleUpperCase('tr'), 420), CW / 2, by + 112)
  }

  // Saha (yatay, üstten)
  const px = 80, py = 200, pw = CW - 160, ph = 700
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(px, py, pw, ph, 14)
  ctx.clip()
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 ? '#2f9e44' : '#37b24d'
    ctx.fillRect(px + (pw / 12) * i, py, pw / 12 + 1, ph)
  }
  ctx.restore()
  const sx = pw / 1200, sy = ph / 600
  ctx.strokeStyle = 'rgba(255,255,255,.9)'
  ctx.lineWidth = 5
  const box = (x: number, y: number, w: number, h: number) => ctx.strokeRect(px + x * sx, py + y * sy, w * sx, h * sy)
  box(20, 20, 1160, 560)
  box(20, 150, 150, 300)
  box(1030, 150, 150, 300)
  box(20, 230, 55, 140)
  box(1125, 230, 55, 140)
  ctx.beginPath()
  ctx.moveTo(px + 600 * sx, py + 20 * sy)
  ctx.lineTo(px + 600 * sx, py + 580 * sy)
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(px + 600 * sx, py + 300 * sy, 85 * sx, 85 * sy, 0, 0, Math.PI * 2)
  ctx.stroke()

  // Oyuncu fotoğrafları (arka plansız olanlar)
  const photos = new Map<string, HTMLImageElement>()
  await Promise.all(
    [...ids('A'), ...ids('B')].map(async (id) => {
      const u = players.get(id)?.photoUrl
      if (isPng(u)) {
        const img = await loadImg(u!)
        if (img) photos.set(id, img)
      }
    }),
  )
  const jersey = (x: number, y: number, s: number, fill: string, light: boolean) => {
    const p = new Path2D(JERSEY)
    ctx.save()
    ctx.translate(x - 30 * s, y - 56 * s)
    ctx.scale(s, s)
    ctx.shadowColor = 'rgba(0,0,0,.45)'
    ctx.shadowBlur = 10
    ctx.shadowOffsetY = 5
    ctx.fillStyle = fill
    ctx.fill(p)
    ctx.shadowColor = 'transparent'
    ctx.lineWidth = 2
    ctx.strokeStyle = light ? '#94a3b8' : '#000'
    ctx.stroke(p)
    ctx.restore()
  }
  for (const side of ['A', 'B'] as const) {
    const team = side === 'A' ? match.teamA : match.teamB
    const light = textColorOn(team.color) !== '#ffffff'
    team.slots.forEach((pid, i) => {
      if (!pid) return
      const p = players.get(pid)
      const pos = slotPos(team, side, i)
      // Sitedeki sahayla aynı yerleşim: yatay X = 100 − y, enine konum %20 yayılmış
      const x = px + ((100 - pos.y) / 100) * pw
      const y = py + (Math.min(95, Math.max(8, 53 + (pos.x - 50) * 1.2)) / 100) * ph
      ctx.fillStyle = 'rgba(0,0,0,.35)'
      ctx.beginPath()
      ctx.ellipse(x, y + 2, 34, 9, 0, 0, Math.PI * 2)
      ctx.fill()
      const photo = photos.get(pid)
      if (photo) {
        const h = 96, w = (photo.width / photo.height) * h
        ctx.drawImage(photo, x - w / 2, y - h, w, h)
        ctx.fillStyle = team.color
        ctx.fillRect(x - 28, y - 3, 56, 6)
      } else {
        jersey(x, y, 1.5, team.color, light)
        ctx.fillStyle = textColorOn(team.color)
        ctx.font = font(600, 30, true)
        ctx.textAlign = 'center'
        ctx.fillText(String(p?.number || initials(p?.name ?? '?')), x, y - 36)
      }
      const rt = ratings.get(pid)
      if (rt != null) {
        ctx.font = font(900, 17)
        const t = match.status === 'finished' ? fmtMatch(rt) : fmtGeneral(rt)
        const tw = ctx.measureText(t).width + 12
        ctx.fillStyle = ratingColor(rt)
        ctx.beginPath()
        ctx.roundRect(x + 30, y - 30, tw, 24, 5)
        ctx.fill()
        ctx.fillStyle = '#fff'
        ctx.textAlign = 'center'
        ctx.fillText(t, x + 30 + tw / 2, y - 18)
      }
      ctx.font = font(800, 19)
      const label = fitText(ctx, p?.name ?? '?', 170)
      const lw = ctx.measureText(label).width + 18
      ctx.fillStyle = '#ffffff'
      ctx.shadowColor = 'rgba(0,0,0,.3)'
      ctx.shadowBlur = 6
      ctx.beginPath()
      ctx.roundRect(x - lw / 2, y + 8, lw, 30, 7)
      ctx.fill()
      ctx.shadowColor = 'transparent'
      ctx.fillStyle = '#0f172a'
      ctx.textAlign = 'center'
      ctx.fillText(label, x, y + 24)
    })
  }

  ctx.font = font(600, 20)
  ctx.fillStyle = 'rgba(255,255,255,.55)'
  ctx.textAlign = 'center'
  ctx.fillText('Halısaha', CW / 2, CH - 50)

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Görsel oluşturulamadı'))), 'image/png'))
}

/** Görseli paylaşır (telefonda paylaşım menüsü, WhatsApp dahil); paylaşılamıyorsa indirir. */
export async function sharePng(blob: Blob, fileName: string, text: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([blob], fileName, { type: 'image/png' })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], text })
      return 'shared'
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled'
    }
  }
  return shareOrDownloadPng(blob, fileName)
}

/** Görseli indirir */
export function downloadPng(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
