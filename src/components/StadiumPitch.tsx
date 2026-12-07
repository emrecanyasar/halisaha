import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode, type RefObject } from 'react'
import type { Match, PitchPos, Player, TeamSide } from '../types'
import { clamp, fmtGeneral, fmtMatch, formatDayHeader, initials, ratingColor } from '../lib/utils'
import { dropTargetOf, slotPos } from '../lib/pitch'
import { cardTier, isCutout } from './PlayerCard'
import PlayerTile, { tileSub } from './PlayerTile'

/**
 * Stadyum gecesi sahası: yandan, orta açıdan perspektif; A takımı solda, B sağda.
 * Kadro verisi bugünkü dikey saha koordinatlarında tutulur (x: genişlik, y: uzunluk, A alt yarı);
 * burada yatay gösterime çevrilir: yatay X = 100 − y, yatay Y = x.
 * Sahne 960 px genişlikte çizilir ve bulunduğu alana göre ölçeklenir.
 * Dar ekranda (telefon) saha dikey çizilir: kale arkasından bakış, A altta, B üstte; koordinatlar doğrudan kullanılır.
 */

type Mode = 'h' | 'v'
const GEO = {
  h: { dw: 960, w: 900, h: 420, tilt: 50, persp: 1100, top: 48 },
  v: { dw: 360, w: 320, h: 500, tilt: 32, persp: 800, top: 18 },
} as const
const MIN_SCALE = 0.6
/** Bu genişliğin altında saha dikey çizilir */
const VERTICAL_BELOW = 640

interface Props {
  match: Match
  players: Map<string, Player>
  editable?: boolean
  onSlotClick?: (side: TeamSide, index: number) => void
  onMove?: (side: TeamSide, index: number, pos: PitchPos) => void
  /** Saha düzleminin DOM referansı (kadro listesinden bırakma hesabı için) */
  pitchRef?: RefObject<HTMLDivElement | null>
  highlight?: boolean
  /** Maç önü: oyuncuların genel ratingi */
  generals?: Map<string, number>
  /** Maç sonu: maç puanları (sonuçlar açıldıysa) */
  ratings?: Map<string, { rating: number }>
  mvpId?: string | null
  goalsBy?: Map<string, number>
  assistsBy?: Map<string, number>
  /** Sahanın altında, iki takımın gol-asist listesinin ortasında gösterilecek düğmeler */
  footer?: ReactNode
  /** Oyuncu figürü: fotoğraf (varsayılan) ya da kart seviyesi renginde mini kart */
  figure?: StadiumFigure
  /** Kart görünümünde oyuncunun genel puanı (0-99) */
  cardValues?: Map<string, number>
}

/** tile: fotoğraf/siluet + puan kutusu ve isim şeridi (tasarım S1) */
export type StadiumFigure = 'photo' | 'card' | 'tile'

/** Ekran noktasını (perspektifli) saha düzleminde dikey saha yüzdesine çevirir */
export const toStadiumPercent = (plane: HTMLElement, clientX: number, clientY: number): PitchPos => {
  const pts = [...plane.querySelectorAll<HTMLElement>('[data-corner]')]
    .sort((a, b) => Number(a.dataset.corner) - Number(b.dataset.corner))
    .map((el) => {
      const r = el.getBoundingClientRect()
      return [r.left, r.top] as const
    })
  const dst = [[0, 0], [100, 0], [100, 100], [0, 100]] as const
  const A: number[][] = [], b: number[] = []
  pts.forEach(([sx, sy], i) => {
    const [u, v] = dst[i]!
    A.push([sx, sy, 1, 0, 0, 0, -u * sx, -u * sy]); b.push(u)
    A.push([0, 0, 0, sx, sy, 1, -v * sx, -v * sy]); b.push(v)
  })
  const h = solve8(A, b)
  const d = h[6]! * clientX + h[7]! * clientY + 1
  const X = (h[0]! * clientX + h[1]! * clientY + h[2]!) / d
  const Y = (h[3]! * clientX + h[4]! * clientY + h[5]!) / d
  // Dikey (telefon): düzlem koordinatı = kayıtlı koordinat
  if (plane.dataset.mode === 'v') return { x: clamp(X, 5, 95), y: clamp(Y, 4, 96) }
  // Yatay: X 0 sol kale → 100 sağ kale, Y 0 uzak kenar → 100 yakın kenar
  return { x: clamp(fromPlaneY(Y), 5, 95), y: clamp(100 - X, 4, 96) }
}

/** 8 bilinmeyenli doğrusal sistem (perspektif dönüşümü / homografi) */
function solve8(A: number[][], b: number[]) {
  const n = 8
  const M = A.map((r, i) => [...r, b[i]!])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r]![c]!) > Math.abs(M[p]![c]!)) p = r
    ;[M[c], M[p]] = [M[p]!, M[c]!]
    for (let r = 0; r < n; r++) {
      if (r === c) continue
      const f = M[r]![c]! / M[c]![c]!
      for (let k = c; k <= n; k++) M[r]![k]! -= f * M[c]![k]!
    }
  }
  return M.map((r, i) => r[n]! / r[i]!)
}

/**
 * Kayıtlı enine konum (0-100) → saha düzlemindeki konum. Perspektifte saha uzak kenara doğru sıkıştığı ve
 * oyuncular ayakta durduğu için dizilişler üstte toplanmış görünür; gösterimde yayılım %20 artırılıp hafif aşağı kaydırılır.
 */
const SPREAD = 1.2, SHIFT = 3
/**
 * Oyuncunun duruş noktası saha düzleminde izleyiciye doğru bu kadar (düzlem pikseli) kaydırılır; ekranda ~21 px aşağı
 * görünür, figür zeminin üstünde kalır. Üste kayık görünmesin diye.
 */
const FIGURE_DROP = 34
/** Dikey sahada (telefon) duruş noktası kaydırması */
const FIGURE_DROP_V = 10
const toPlaneY = (x: number) => clamp(50 + SHIFT + (x - 50) * SPREAD, 3, 97)
const fromPlaneY = (y: number) => 50 + (y - 50 - SHIFT) / SPREAD

const shortName = (name: string) => (name.length <= 12 ? name : name.split(' ')[0]!)
const DRAG_THRESHOLD = 6
/** Kart + isim görünümü: kart 92 px genişlik, ~100 px yükseklik; dikey (telefon) sahada küçültülür */
const TILE_W = 92
const TILE_H = 100
const TILE_K = { h: 1, v: 0.85 } as const

interface DragState {
  key: string
  side: TeamSide
  index: number
  startX: number
  startY: number
  moved: boolean
  pos: PitchPos
  /** Tutulan nokta ile oyuncunun ayak noktası arasındaki fark: sürüklerken forma parmağın altında kalır */
  offset: PitchPos
}

/** Kart görünümü: kart seviyesi renginde zemin, solda üstte genel puan, fotoğraf ya da numara, altta takım rengi */
function MiniCard({ color, ovr, photo, label }: { color: string; ovr?: number; photo?: string; label: string | number }) {
  const tier = cardTier(ovr ?? null)
  return (
    <span className="absolute bottom-0 left-1/2 h-[58px] w-11 -translate-x-1/2 overflow-hidden shadow-[0_6px_10px_rgba(0,0,0,.5)]" style={{ background: tier.bg, color: tier.ink, borderBottom: `3px solid ${color}` }}>
      <span className="absolute left-1 top-0.5 font-display text-[12px]">{ovr ?? '–'}</span>
      {photo ? (
        <img src={photo} alt="" draggable={false} className={`pointer-events-none absolute bottom-0 left-1/2 h-[44px] w-[40px] max-w-none -translate-x-1/2 object-bottom ${isCutout(photo) ? 'object-contain' : 'object-cover'}`} style={isCutout(photo) ? undefined : { objectPosition: '50% 28%' }} />
      ) : (
        <b className="absolute inset-x-0 bottom-2 text-center text-[17px]" style={{ fontFamily: '"Oswald", "Arial Narrow", sans-serif' }}>{label}</b>
      )}
    </span>
  )
}

function Jersey({ fill, light }: { fill: string; light: boolean }) {
  return (
    <svg viewBox="0 0 60 56" className="absolute inset-0 h-full w-full drop-shadow-[0_6px_6px_rgba(0,0,0,.45)]" aria-hidden>
      <path
        d="M20 3 L8 8 L1 22 L10 27 L13 21 L13 54 L47 54 L47 21 L50 27 L59 22 L52 8 L40 3 C37 9 23 9 20 3 Z"
        fill={fill}
        stroke={light ? '#94a3b8' : '#000'}
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function PitchSvgV() {
  return (
    <svg viewBox="0 0 600 1200" preserveAspectRatio="none" className="h-full w-full" aria-hidden>
      {Array.from({ length: 12 }, (_, i) => (
        <rect key={i} x="0" y={i * 100} width="600" height="100" fill={i % 2 ? '#2f9e44' : '#37b24d'} />
      ))}
      <g fill="none" stroke="rgba(255,255,255,.9)" strokeWidth="6">
        <rect x="20" y="20" width="560" height="1160" />
        <line x1="20" y1="600" x2="580" y2="600" />
        <circle cx="300" cy="600" r="85" />
        <rect x="150" y="20" width="300" height="150" />
        <rect x="150" y="1030" width="300" height="150" />
        <rect x="230" y="20" width="140" height="55" />
        <rect x="230" y="1125" width="140" height="55" />
        <rect x="255" y="4" width="90" height="16" />
        <rect x="255" y="1180" width="90" height="16" />
      </g>
      <circle cx="300" cy="600" r="7" fill="#fff" />
    </svg>
  )
}

function PitchSvg() {
  return (
    <svg viewBox="0 0 1200 600" preserveAspectRatio="none" className="h-full w-full" aria-hidden>
      {Array.from({ length: 12 }, (_, i) => (
        <rect key={i} x={i * 100} y="0" width="100" height="600" fill={i % 2 ? '#2f9e44' : '#37b24d'} />
      ))}
      <g fill="none" stroke="rgba(255,255,255,.9)" strokeWidth="5">
        <rect x="20" y="20" width="1160" height="560" />
        <line x1="600" y1="20" x2="600" y2="580" />
        <circle cx="600" cy="300" r="85" />
        <rect x="20" y="150" width="150" height="300" />
        <rect x="1030" y="150" width="150" height="300" />
        <rect x="20" y="230" width="55" height="140" />
        <rect x="1125" y="230" width="55" height="140" />
        <path d="M170 235 A 85 85 0 0 1 170 365" />
        <path d="M1030 235 A 85 85 0 0 0 1030 365" />
        <rect x="4" y="255" width="16" height="90" />
        <rect x="1180" y="255" width="16" height="90" />
      </g>
      <circle cx="600" cy="300" r="6" fill="#fff" />
    </svg>
  )
}

/** Gol ikonu: beyaz top */
function Ball() {
  return (
    <svg viewBox="0 0 20 20" className="inline-block h-[1.25em] w-[1.25em] align-[-.25em]" aria-label="Gol">
      <circle cx="10" cy="10" r="9" fill="#fff" stroke="#0f172a" strokeWidth="1" />
      <path d="M10 6.2l3.3 2.4-1.3 3.9H8l-1.3-3.9z" fill="#0f172a" />
      <path d="M10 1.2v5M13.3 8.6l4.6-1.6M12 12.5l2.9 4.1M8 12.5l-2.9 4.1M6.7 8.6L2.1 7" stroke="#0f172a" strokeWidth="1" />
    </svg>
  )
}

/** Asist ikonu: krampon (rengi currentColor) */
function Cleat() {
  return (
    <svg viewBox="0 0 22 14" className="inline-block h-[1.1em] w-[1.45em] align-[-.15em]" aria-label="Asist">
      <path d="M1.6 9.6C1.3 7.6 2.2 6.2 4 6l4.2-.5c1.2-1.7 2.8-3.1 4.5-3.1h1.2c.5 1.8 2.3 2.9 4.5 3.7 1.7.6 2.4 2 2.1 3.5z" fill="currentColor" />
      <path d="M12.4 4.2l1.8 1.6M11.2 5.3l1.8 1.5" stroke="#0f172a" strokeWidth=".9" strokeLinecap="round" opacity=".55" />
      <rect x="1.4" y="9.4" width="19.2" height="1.8" rx=".9" fill="currentColor" opacity=".8" />
      <g fill="currentColor">
        <rect x="3" y="11" width="1.6" height="2.2" rx=".4" />
        <rect x="6.6" y="11" width="1.6" height="2.2" rx=".4" />
        <rect x="12.4" y="11" width="1.6" height="2.2" rx=".4" />
        <rect x="16.6" y="11" width="1.6" height="2.2" rx=".4" />
      </g>
    </svg>
  )
}

export default function StadiumPitch({ match, players, editable, onSlotClick, onMove, pitchRef, highlight, generals, ratings, mvpId, goalsBy, assistsBy, footer, figure = 'photo', cardValues }: Props) {
  const innerRef = useRef<HTMLDivElement>(null)
  const plane = pitchRef ?? innerRef
  const wrapRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const [mode, setMode] = useState<Mode>('h')
  const geo = GEO[mode]
  const vert = mode === 'v'
  const [stageH, setStageH] = useState(600)
  const [drag, setDrag] = useState<DragState | null>(null)
  const [hint, setHint] = useState<string | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const update = (d: DragState | null) => {
    dragRef.current = d
    setDrag(d)
  }

  // Sahne bulunduğu genişliğe göre ölçeklenir
  useLayoutEffect(() => {
    const fit = () => {
      if (!wrapRef.current || !stageRef.current) return
      const w = wrapRef.current.clientWidth
      if (w < VERTICAL_BELOW) {
        // Telefon: dikey saha, genişliğe sığar (çok büyümesin)
        setMode('v')
        setScale(Math.min(1.3, w / GEO.v.dw))
      } else {
        // Yatay saha; çok küçülmesin: en az %60, sığmazsa yana kayar
        setMode('h')
        setScale(Math.max(MIN_SCALE, w / GEO.h.dw))
      }
      setStageH(stageRef.current.offsetHeight)
    }
    fit()
    const ro = new ResizeObserver(fit)
    if (wrapRef.current) ro.observe(wrapRef.current)
    if (stageRef.current) ro.observe(stageRef.current)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    if (!hint) return
    const t = window.setTimeout(() => setHint(null), 2200)
    return () => window.clearTimeout(t)
  }, [hint])

  const finished = match.status === 'finished'
  const scoreA = match.goals.filter((g) => g.team === 'A').length
  const scoreB = match.goals.length - scoreA
  const target = drag?.moved ? dropTargetOf(match, drag.side, drag.index, drag.pos) : null
  const targetKey = target && (target.kind === 'swap' || target.kind === 'empty') ? `${target.side}-${target.index}` : null
  const crossing = !!target && target.kind === 'none'

  const avgOf = (side: TeamSide) => {
    const ids = (side === 'A' ? match.teamA : match.teamB).slots.filter((s): s is string => !!s)
    const vals = ids.map((id) => (finished ? ratings?.get(id)?.rating : generals?.get(id))).filter((v): v is number => v != null)
    if (!vals.length) return null
    const m = vals.reduce((a, b) => a + b, 0) / vals.length
    return finished ? fmtMatch(m) : fmtGeneral(m)
  }

  const onDown = (e: RPointerEvent, side: TeamSide, index: number, current: PitchPos, filled: boolean) => {
    if (!editable) return
    if (filled) (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
    const grab = plane.current ? toStadiumPercent(plane.current, e.clientX, e.clientY) : current
    const offset = { x: current.x - grab.x, y: current.y - grab.y }
    update({ key: `${side}-${index}`, side, index, startX: e.clientX, startY: e.clientY, moved: false, pos: current, offset })
  }
  const onPointerMove = (e: RPointerEvent) => {
    const d = dragRef.current
    if (!d || !plane.current) return
    const team = d.side === 'A' ? match.teamA : match.teamB
    if (!team.slots[d.index]) return
    const moved = d.moved || Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > DRAG_THRESHOLD
    if (!moved) return
    const p = toStadiumPercent(plane.current, e.clientX, e.clientY)
    update({ ...d, moved, pos: { x: clamp(p.x + d.offset.x, 5, 95), y: clamp(p.y + d.offset.y, 4, 96) } })
  }
  const onUp = () => {
    const d = dragRef.current
    if (!d) return
    const round = (n: number) => Math.round(n * 10) / 10
    if (d.moved) {
      const pos = { x: round(d.pos.x), y: round(d.pos.y) }
      if (dropTargetOf(match, d.side, d.index, pos).kind === 'none') setHint('Takım değiştirmek için bir oyuncunun üstüne bırak')
      else onMove?.(d.side, d.index, pos)
    } else onSlotClick?.(d.side, d.index)
    update(null)
  }

  /** TV yayın bandındaki takım bloğu: takım renginde zemin, ad ve ortalama puan */
  const TeamBlock = ({ side, right }: { side: TeamSide; right?: boolean }) => {
    const team = side === 'A' ? match.teamA : match.teamB
    const avg = avgOf(side)
    const light = team.color === '#f8fafc' || team.color === '#ffffff'
    const name = vert ? team.name.slice(0, 3).toLocaleUpperCase('tr') : team.name.toLocaleUpperCase('tr')
    const av = avg && (
      <small className="font-sans text-[11px] font-extrabold tracking-normal opacity-80" title={finished ? 'Ortalama maç puanı' : 'Ortalama genel rating'}>
        {avg}
      </small>
    )
    return (
      <span className={`flex items-center tracking-[.06em] ${vert ? 'gap-1.5 px-2.5 text-[15px]' : 'gap-2 px-4 text-[20px]'}`} style={{ background: team.color, color: light ? '#111' : '#fff' }}>
        {right ? <>{av}{name}</> : <>{name}{av}</>}
      </span>
    )
  }

  const goalList = (side: TeamSide) =>
    (side === 'A' ? match.teamA : match.teamB).slots
      .filter((id): id is string => !!id && ((goalsBy?.get(id) ?? 0) > 0 || (assistsBy?.get(id) ?? 0) > 0))
      .sort((a, b) => (goalsBy?.get(b) ?? 0) - (goalsBy?.get(a) ?? 0) || (assistsBy?.get(b) ?? 0) - (assistsBy?.get(a) ?? 0))

  const cos = Math.cos((geo.tilt * Math.PI) / 180)
  const lift = Math.round(geo.h * (1 - cos) - 10)
  /**
   * Saha düzlemindeki bir duruş noktasının perspektif kabındaki ekran konumu ve derinlik ölçeği.
   * Düzlem: genişlik w, yükseklik h, ortalı; dönüş ekseni alt kenar; önce rotateX(tilt), sonra yukarı kaydırma (lift).
   */
  const project = (at: PitchPos) => {
    const px = vert ? (at.x / 100) * geo.w : ((100 - at.y) / 100) * geo.w
    const py = vert ? (at.y / 100) * geo.h + FIGURE_DROP_V : (toPlaneY(at.x) / 100) * geo.h + FIGURE_DROP
    const t = (geo.tilt * Math.PI) / 180
    const dy = py - geo.h
    const z = dy * Math.sin(t)
    const x0 = (geo.dw - geo.w) / 2 + px
    const y0 = geo.h + dy * Math.cos(t) - lift
    const k = geo.persp / (geo.persp - z)
    return { x: geo.dw / 2 + (x0 - geo.dw / 2) * k, y: y0 * k, s: k }
  }
  return (
    <div ref={wrapRef} className="relative overflow-x-auto overflow-y-hidden rounded-2xl" style={{ height: stageH * scale }}>
      <div className="relative mx-auto" style={{ width: geo.dw * scale, height: stageH * scale }}>
      <div
        ref={stageRef}
        className="on-media absolute left-0 top-0 select-none overflow-hidden text-white"
        style={{ width: geo.dw, transform: `scale(${scale})`, transformOrigin: '0 0', background: 'radial-gradient(120% 70% at 50% 0%, #1e3a8a 0%, #0b1530 55%, #050a18 100%)' }}
      >
        {/* tribün ve ışıklar */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-44" style={{ background: 'repeating-linear-gradient(90deg, rgba(255,255,255,.05) 0 3px, transparent 3px 9px), linear-gradient(180deg, rgba(255,255,255,.06), transparent)' }} />
        <span className="pointer-events-none absolute -top-12 left-[7%] h-52 w-52" style={{ background: 'radial-gradient(circle, rgba(255,255,240,.55), transparent 65%)' }} />
        <span className="pointer-events-none absolute -top-12 right-[7%] h-52 w-52" style={{ background: 'radial-gradient(circle, rgba(255,255,240,.55), transparent 65%)' }} />

        {/* TV yayın bandı skorbord */}
        <div className={`relative z-10 mx-auto w-max max-w-[96%] ${vert ? 'mt-2.5' : 'mt-3.5'}`}>
          <div className="flex items-stretch shadow-[0_10px_30px_rgba(0,0,0,.5)]" style={{ fontFamily: '"Oswald", "Arial Narrow", "Roboto Condensed", "Inter", system-ui, sans-serif' }}>
            <TeamBlock side="A" />
            <span className={`grid place-items-center bg-black leading-none text-white ${vert ? 'px-3 py-1.5 text-[20px]' : 'px-4 py-2 text-[24px]'}`}>
              {finished ? `${scoreA} – ${scoreB}` : match.time}
            </span>
            <TeamBlock side="B" right />
          </div>
          <div className={`mt-1 text-center font-sans font-bold uppercase tracking-[.14em] text-white/70 ${vert ? 'text-[8px]' : 'text-[10px]'}`}>
            {finished
              ? `Maç sonu · ${formatDayHeader(match.date)}`
              : [formatDayHeader(match.date), match.venue, `${match.playersPerSide}v${match.playersPerSide}`].filter(Boolean).join(' · ')}
          </div>
        </div>

        {/* saha */}
        <div className="relative" style={{ marginTop: geo.top, perspective: geo.persp, perspectiveOrigin: '50% 0%', height: Math.round(geo.h * cos + 30) }}>
          <div
            ref={plane}
            data-mode={mode}
            className="relative mx-auto"
            style={{ width: geo.w, height: geo.h, transformStyle: 'preserve-3d', transformOrigin: '50% 100%', transform: `translateY(${-lift}px) rotateX(${geo.tilt}deg)` }}
          >
            <div className={`absolute inset-0 overflow-hidden rounded-md shadow-[0_30px_60px_rgba(0,0,0,.45)] ${highlight ? 'ring-[6px] ring-amber-300/70' : ''}`}>
              {vert ? <PitchSvgV /> : <PitchSvg />}
            </div>
            {[{ l: 0, t: 0 }, { l: 100, t: 0 }, { l: 100, t: 100 }, { l: 0, t: 100 }].map((c, i) => (
              <span key={i} data-corner={i} className="absolute h-px w-px" style={{ left: `${c.l}%`, top: `${c.t}%` }} />
            ))}
            {(['A', 'B'] as const).map((side) => {
              const team = side === 'A' ? match.teamA : match.teamB
              const light = team.color === '#f8fafc' || team.color === '#ffffff'
              return team.slots.map((pid, i) => {
                const key = `${side}-${i}`
                const p = pid ? players.get(pid) : undefined
                const base = slotPos(team, side, i)
                const dragging = drag?.key === key && drag.moved
                const at = dragging ? drag.pos : base
                const isTarget = targetKey === key
                const gen = pid && !finished ? generals?.get(pid) : undefined
                const r = pid && finished ? ratings?.get(pid)?.rating : undefined
                const g = pid ? goalsBy?.get(pid) ?? 0 : 0
                const a = pid ? assistsBy?.get(pid) ?? 0 : 0
                return (
                  <div key={key} className="absolute" style={{ ...(vert ? { left: `${at.x}%`, top: `calc(${at.y}% + ${FIGURE_DROP_V}px)` } : { left: `${100 - at.y}%`, top: `calc(${toPlaneY(at.x)}% + ${FIGURE_DROP}px)` }), transformStyle: 'preserve-3d', zIndex: dragging ? 130 : Math.round(vert ? at.y : at.x) }}>
                    {!(p && figure === 'tile') && <span className="absolute h-[11px] w-9 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/40 blur-[2px]" />}
                    <div
                      role={editable ? 'button' : undefined}
                      tabIndex={editable ? 0 : undefined}
                      aria-label={p ? p.name : 'Boş yer'}
                      onPointerDown={(e) => onDown(e, side, i, base, !!pid)}
                      onPointerMove={onPointerMove}
                      onPointerUp={onUp}
                      onPointerCancel={() => update(null)}
                      onKeyDown={(e) => editable && (e.key === 'Enter' || e.key === ' ') && onSlotClick?.(side, i)}
                      className={`absolute bottom-0 left-0 flex flex-col items-center ${editable ? 'cursor-grab touch-none active:cursor-grabbing' : ''}`}
                      style={{ transform: `translateX(-50%) rotateX(${-geo.tilt}deg)`, transformOrigin: '50% 100%' }}
                    >
                      {p && figure === 'tile' ? (
                        <span className="block" style={{ width: TILE_W * TILE_K[mode], height: TILE_H * TILE_K[mode] }} />
                      ) : p ? (
                        <span
                          className={`relative grid h-[45px] w-12 place-items-center transition-transform ${dragging ? 'scale-110' : ''} ${isTarget ? 'scale-110' : ''} ${dragging && crossing ? 'opacity-60' : ''}`}
                          style={{ color: light ? '#0f172a' : '#fff' }}
                        >
                          {figure === 'card' ? (
                            <MiniCard color={team.color} ovr={cardValues?.get(p.id)} photo={p.photoUrl} label={p.number || initials(p.name)} />
                          ) : p.photoUrl && isCutout(p.photoUrl) ? (
                            // Arka plansız kart fotoğrafı: sadece kişi, altta takım renginde ince çizgi
                            <>
                              <img src={p.photoUrl} alt="" draggable={false} className="pointer-events-none absolute bottom-0 left-1/2 h-[58px] w-[54px] max-w-none -translate-x-1/2 object-contain object-bottom drop-shadow-[0_6px_6px_rgba(0,0,0,.5)]" />
                              <span className="absolute -bottom-0.5 left-1/2 h-1 w-9 -translate-x-1/2 rounded-full" style={{ background: team.color, boxShadow: light ? 'inset 0 0 0 1px #94a3b8' : undefined }} />
                            </>
                          ) : p.photoUrl ? (
                            <img src={p.photoUrl} alt="" draggable={false} className="pointer-events-none h-11 w-11 rounded-full border-[3px] object-cover shadow-[0_6px_10px_rgba(0,0,0,.5)]" style={{ borderColor: team.color, objectPosition: '50% 28%' }} />
                          ) : (
                            <>
                              <Jersey fill={team.color} light={light} />
                              <b className="relative mt-1 text-[15px]" style={{ fontFamily: '"Oswald", "Arial Narrow", "Roboto Condensed", "Inter", system-ui, sans-serif' }}>{p.number || initials(p.name)}</b>
                            </>
                          )}
                          {isTarget && <span className="absolute -inset-1 rounded-full ring-4 ring-amber-300" />}
                          {mvpId && pid === mvpId && (
                            <span className="absolute -right-2 -top-2.5 grid h-[18px] w-[18px] place-items-center rounded-full bg-amber-500 text-[10px] shadow-[0_0_10px_rgba(245,158,11,.8)]" title="Maçın oyuncusu">★</span>
                          )}
                        </span>
                      ) : (
                        <span className={`grid h-10 w-10 place-items-center rounded-full border-2 border-dashed text-lg ${isTarget ? 'border-amber-300 bg-amber-300/30' : 'border-white/60 bg-black/25'}`}>+</span>
                      )}
                      {/* Koyu isim çipi, gol/asist içinde, puan kutusu yapışık */}
                      {!(p && figure === 'tile') && <span className="mt-0.5 flex whitespace-nowrap text-[10px] font-extrabold shadow">
                        <span className="bg-black/80 px-1.5 py-px text-white">
                          {p ? shortName(p.name) : editable ? 'Ekle' : 'Boş'}
                          {(g > 0 || a > 0) && (
                            <span className="ml-1 text-amber-200">
                              {g > 0 && `${g}G`}
                              {g > 0 && a > 0 && ' '}
                              {a > 0 && `${a}A`}
                            </span>
                          )}
                        </span>
                        {(gen ?? r) != null && (
                          <span className="px-1 py-px font-black text-white" style={{ background: ratingColor((gen ?? r)!) }}>
                            {gen != null ? fmtGeneral(gen) : fmtMatch(r!)}
                          </span>
                        )}
                      </span>}
                    </div>
                  </div>
                )
              })
            })}
          </div>
          {figure === 'tile' && (
            <div className="pointer-events-none absolute inset-0">
              {(['A', 'B'] as const).flatMap((side) => {
                const team = side === 'A' ? match.teamA : match.teamB
                return team.slots.map((pid, i) => {
                  const p = pid ? players.get(pid) : undefined
                  if (!p) return null
                  const key = `${side}-${i}`
                  const dragging = drag?.key === key && drag.moved
                  const at = dragging ? drag.pos : slotPos(team, side, i)
                  const { x, y, s: k } = project(at)
                  const r = finished ? ratings?.get(p.id)?.rating : undefined
                  return (
                    <div
                      key={key}
                      className={`absolute ${dragging && crossing ? 'opacity-60' : ''}`}
                      style={{ left: x, top: y, width: TILE_W, transform: `translate(-50%, -100%) scale(${k * TILE_K[mode] * (dragging || targetKey === key ? 1.1 : 1)})`, transformOrigin: '50% 100%', zIndex: dragging ? 999 : Math.round(y) }}
                    >
                      <PlayerTile
                        compact
                        player={p}
                        color={team.color}
                        rating={r}
                        label={p.number || initials(p.name)}
                        sub={tileSub(p, team.name, goalsBy?.get(p.id) ?? 0, assistsBy?.get(p.id) ?? 0)}
                        mvp={!!mvpId && p.id === mvpId}
                        ring={targetKey === key ? 'ring-4 ring-amber-300' : ''}
                      />
                    </div>
                  )
                })
              })}
            </div>
          )}
        </div>

        {/* maç sonu: gol ve asistler, her takım kendi tarafında */}
        {finished || footer ? (
          <div className={`relative z-10 grid items-start text-xs ${vert ? 'grid-cols-2 gap-x-4 gap-y-3 px-4 pb-3' : 'grid-cols-[1fr_auto_1fr] gap-6 px-6 pb-4'}`}>
            {(['A', 'B'] as const).flatMap((side) => [
              ...(side === 'B' && !vert ? [<div key="footer" className="flex flex-col items-center gap-2 self-center">{footer}</div>] : []),
              <div key={side} className={`flex flex-col gap-0.5 ${side === 'B' ? 'items-end text-right' : ''}`}>
                <h5 className="mb-0.5 text-[10px] font-semibold uppercase tracking-[.12em] text-white/55">{(side === 'A' ? match.teamA : match.teamB).name} · gol ve asist</h5>
                {goalList(side).map((id) => (
                  <span key={id} className="flex items-center gap-1.5 text-white/90">
                    <b className="font-extrabold">{players.get(id)?.name ?? '?'}</b>
                    {(goalsBy?.get(id) ?? 0) > 0 && <span className="inline-flex items-center gap-0.5"><Ball />{(goalsBy?.get(id) ?? 0) > 1 && goalsBy?.get(id)}</span>}
                    {(assistsBy?.get(id) ?? 0) > 0 && <small className="inline-flex items-center gap-0.5 font-bold text-white/65"><Cleat />{(assistsBy?.get(id) ?? 0) > 1 && assistsBy?.get(id)}</small>}
                  </span>
                ))}
                {goalList(side).length === 0 && <span className="text-white/50">—</span>}
              </div>,
            ])}
            {vert && footer && <div className="col-span-2 flex flex-wrap justify-center gap-2">{footer}</div>}
          </div>
        ) : (
          <div className="h-3" />
        )}

        {(hint || (drag?.moved && target && target.kind !== 'move')) && (
          <span className="pointer-events-none absolute inset-x-0 top-1/2 z-40 flex justify-center px-3">
            <span className="rounded-full bg-black/75 px-3 py-1.5 text-center text-sm font-semibold shadow-lg">
              {hint ??
                (target!.kind === 'swap'
                  ? `${players.get((target!.side === 'A' ? match.teamA : match.teamB).slots[target!.index]!)?.name ?? 'Oyuncu'} ile yer değiştir`
                  : target!.kind === 'empty'
                    ? `${(target!.side === 'A' ? match.teamA : match.teamB).name} takımına geç`
                    : 'Bir oyuncunun üstüne bırak')}
            </span>
          </span>
        )}
      </div>
      </div>
    </div>
  )
}
