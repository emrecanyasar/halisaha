import { useEffect, useRef, useState, type PointerEvent as RPointerEvent, type RefObject } from 'react'
import type { Match, PitchPos, Player, TeamSide } from '../types'
import { clamp, fmtMatch, initials, ratingColor } from '../lib/utils'
import { dropTargetOf, slotPos } from '../lib/pitch'
import { cardTier } from './PlayerCard'
import PlayerTile, { tileSub } from './PlayerTile'

interface Props {
  match: Match
  players: Map<string, Player>
  ratings?: Map<string, { rating: number }>
  mvpId?: string | null
  editable?: boolean
  onSlotClick?: (side: TeamSide, index: number) => void
  /** Oyuncu sürüklenip bırakıldığında yeni konum (saha yüzdesi) */
  onMove?: (side: TeamSide, index: number, pos: PitchPos) => void
  goalsBy?: Map<string, number>
  assistsBy?: Map<string, number>
  /** Dışarıdan (kadro listesinden) bırakma hesabı için sahanın DOM referansı */
  pitchRef?: RefObject<HTMLDivElement | null>
  /** Masaüstü: saha ekran yüksekliğine sığacak kadar büyür */
  fit?: boolean
  /** Bırakma sırasında sahayı vurgula */
  highlight?: boolean
  /** Oyuncuların sahadaki görünümü (varsayılan: daire) */
  display?: PitchDisplay
  /** Kart görünümünde oyuncunun genel puanı (0-99) */
  cardValues?: Map<string, number>
}

/** tile: açık yeşil sahada fotoğraf/siluet + puan kutusu ve isim şeridi (tasarım S1) */
export type PitchDisplay = 'shirt' | 'dot' | 'card' | 'pill' | 'tile'

/** Takım renginde forma, üstünde numara */
export function Shirt({ color, ink, label, size = 40 }: { color: string; ink: string; label: string | number; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden className="drop-shadow-[0_2px_3px_rgba(0,0,0,.45)]">
      <path d="M13 3 L4 8 L7.5 16.5 L12 14.5 L12 37 L28 37 L28 14.5 L32.5 16.5 L36 8 L27 3 C25 6.5 15 6.5 13 3 Z" fill={color} stroke="rgba(0,0,0,.35)" strokeWidth="1" />
      <text x="20" y="28" textAnchor="middle" fontFamily="Archivo, Inter, sans-serif" fontWeight="900" fontSize="13" fill={ink}>
        {label}
      </text>
    </svg>
  )
}

/** Ekran koordinatını saha yüzdesine çevirir */
export const toPitchPercent = (el: HTMLElement, clientX: number, clientY: number): PitchPos => {
  const r = el.getBoundingClientRect()
  return {
    x: clamp(((clientX - r.left) / r.width) * 100, 5, 95),
    y: clamp(((clientY - r.top) / r.height) * 100, 4, 96),
  }
}

/** Sahadaki etiket: kısa isimler tam ("Emre Can", "H. Turan"), uzunlarda ilk kelime */
const shortName = (name: string) => (name.length <= 10 ? name : name.split(' ')[0]!)

const DRAG_THRESHOLD = 6 // px: bundan az hareket "dokunma" sayılır

interface DragState {
  key: string
  side: TeamSide
  index: number
  startX: number
  startY: number
  moved: boolean
  pos: PitchPos
}

export default function Pitch({ match, players, ratings, mvpId, editable, onSlotClick, onMove, goalsBy, assistsBy, pitchRef, fit, highlight, display = 'dot', cardValues }: Props) {
  const tile = display === 'tile'
  const innerRef = useRef<HTMLDivElement>(null)
  const ref = pitchRef ?? innerRef
  const [drag, setDrag] = useState<DragState | null>(null)
  const [hint, setHint] = useState<string | null>(null)
  useEffect(() => {
    if (!hint) return
    const t = window.setTimeout(() => setHint(null), 2200)
    return () => window.clearTimeout(t)
  }, [hint])
  const sides: TeamSide[] = ['B', 'A']
  // Sürüklerken bırakılınca etkilenecek yer (yer değiştirilecek oyuncu ya da geçilecek boş yer)
  const target = drag?.moved ? dropTargetOf(match, drag.side, drag.index, drag.pos) : null
  const targetKey = target && (target.kind === 'swap' || target.kind === 'empty') ? `${target.side}-${target.index}` : null
  const crossing = !!target && target.kind === 'none'

  const toPercent = (clientX: number, clientY: number): PitchPos => toPitchPercent(ref.current!, clientX, clientY)

  // Sürükleme durumu ref'te tutulur: hızlı dokunuşlarda React yeniden çizmeden pointerup gelebilir
  const dragRef = useRef<DragState | null>(null)
  const update = (d: DragState | null) => {
    dragRef.current = d
    setDrag(d)
  }

  const onDown = (e: RPointerEvent, side: TeamSide, index: number, current: PitchPos, filled: boolean) => {
    if (!editable) return
    if (!filled) {
      // Boş yerler sürüklenmez, dokununca seçim açılır
      update({ key: `${side}-${index}`, side, index, startX: e.clientX, startY: e.clientY, moved: false, pos: current })
      return
    }
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
    update({ key: `${side}-${index}`, side, index, startX: e.clientX, startY: e.clientY, moved: false, pos: current })
  }
  const onPointerMove = (e: RPointerEvent) => {
    const d = dragRef.current
    if (!d) return
    const team = d.side === 'A' ? match.teamA : match.teamB
    if (!team.slots[d.index]) return
    const moved = d.moved || Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > DRAG_THRESHOLD
    if (!moved) return
    update({ ...d, moved, pos: toPercent(e.clientX, e.clientY) })
  }
  const onUp = () => {
    const d = dragRef.current
    if (!d) return
    const round = (n: number) => Math.round(n * 10) / 10
    if (d.moved) {
      const pos = { x: round(d.pos.x), y: round(d.pos.y) }
      if (dropTargetOf(match, d.side, d.index, pos).kind === 'none') setHint('Takım değiştirmek için bir oyuncunun üstüne bırak')
      else onMove?.(d.side, d.index, pos)
    }
    else onSlotClick?.(d.side, d.index)
    update(null)
  }

  return (
    <div
      ref={ref}
      className={`on-media relative mx-auto aspect-[68/105] overflow-hidden rounded-2xl border select-none transition-shadow [container-type:inline-size] ${
        fit ? 'max-w-full' : 'w-full max-w-md'
      } ${highlight ? 'border-brand shadow-[0_0_0_4px_rgba(22,163,74,.25)]' : 'border-line'}`}
      style={{
        background: tile ? 'repeating-linear-gradient(0deg, #2fb34f 0 10%, #29a447 10% 20%)' : 'repeating-linear-gradient(0deg, #15803d 0 10%, #166534 10% 20%)',
        ...(fit ? { height: 'max(520px, calc(100vh - 10rem))' } : {}),
      }}
    >
      <PitchLines strong={tile} />
      {sides.map((side) => {
        const team = side === 'A' ? match.teamA : match.teamB
        return team.slots.map((pid, i) => {
          const key = `${side}-${i}`
          const p = pid ? players.get(pid) : undefined
          const r = pid ? ratings?.get(pid)?.rating : undefined
          const g = pid ? goalsBy?.get(pid) ?? 0 : 0
          const a = pid ? assistsBy?.get(pid) ?? 0 : 0
          const base = slotPos(team, side, i)
          const dragging = drag?.key === key && drag.moved
          const isTarget = targetKey === key
          const at = dragging ? drag.pos : base
          return (
            <div
              key={key}
              role={editable ? 'button' : undefined}
              tabIndex={editable ? 0 : undefined}
              aria-label={p ? p.name : 'Boş yer'}
              onPointerDown={(e) => onDown(e, side, i, base, !!pid)}
              onPointerMove={onPointerMove}
              onPointerUp={onUp}
              onPointerCancel={() => update(null)}
              onKeyDown={(e) => editable && (e.key === 'Enter' || e.key === ' ') && onSlotClick?.(side, i)}
              className={`absolute flex ${tile && p ? 'w-[clamp(78px,25cqw,124px)]' : 'w-[clamp(64px,20cqw,96px)]'} -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5 ${
                editable ? 'cursor-grab touch-none active:cursor-grabbing' : ''
              } ${dragging ? 'z-20 scale-110' : 'z-10 transition-[left,top] duration-200'}`}
              style={{ left: `${at.x}%`, top: `${at.y}%` }}
            >
              <span className={`relative transition-transform ${isTarget ? 'scale-110' : ''} ${dragging && crossing ? 'opacity-60' : ''}`}>
                {p && tile ? (
                  <PlayerTile
                    player={p}
                    color={team.color}
                    rating={r}
                    label={p.number || i + 1}
                    sub={tileSub(p, team.name, g, a)}
                    mvp={!!mvpId && pid === mvpId}
                    ring={dragging ? 'ring-4 ring-white/40' : isTarget ? 'ring-4 ring-amber-300' : ''}
                  />
                ) : p ? (
                  <PlayerMark
                    display={display}
                    name={p.name}
                    label={p.number || i + 1}
                    initials={initials(p.name)}
                    color={team.color}
                    card={cardValues?.get(p.id)}
                    ring={dragging ? 'ring-4 ring-white/40' : isTarget ? 'ring-4 ring-amber-300' : ''}
                  />
                ) : (
                  <span className={`grid size-[clamp(36px,9.5cqw,52px)] place-items-center rounded-full border-2 border-dashed text-lg text-white/80 ${isTarget ? 'scale-110 border-amber-300 bg-amber-300/30' : 'border-white/60'} ${editable ? 'bg-black/20 hover:bg-black/40' : 'bg-black/10'}`}>
                    +
                  </span>
                )}
                {!tile && r != null && (
                  <span className="absolute -right-4 -top-1.5 rounded px-1 text-[10px] font-bold leading-4 text-white shadow" style={{ background: ratingColor(r) }}>
                    {fmtMatch(r)}
                  </span>
                )}
                {!tile && mvpId && pid === mvpId && (
                  <span className="absolute -left-3 -top-1.5 text-sm drop-shadow" title="Maçın oyuncusu">⭐</span>
                )}
                {!tile && g > 0 && (
                  <span className="absolute -bottom-1 -right-2.5 rounded-full bg-white px-1 text-[9px] font-bold leading-4 text-black shadow">
                    ⚽{g > 1 ? g : ''}
                  </span>
                )}
              </span>
              {!(p && (display === 'pill' || tile)) && (
                <span className="max-w-full truncate rounded bg-black/55 px-1.5 text-[clamp(11px,2.9cqw,14px)] font-semibold leading-[1.4] text-white">
                  {p ? shortName(p.name) : editable ? 'Ekle' : 'Boş'}
                </span>
              )}
            </div>
          )
        })
      })}
      {(hint || (drag?.moved && target && target.kind !== 'move')) && (
        <span className="pointer-events-none absolute inset-x-0 top-1/2 z-30 flex -translate-y-1/2 justify-center px-3">
          <span className="rounded-full bg-black/70 px-3 py-1.5 text-center text-xs font-semibold text-white shadow-lg">
            {hint ??
              (target!.kind === 'swap'
                ? `${players.get((target!.side === 'A' ? match.teamA : match.teamB).slots[target!.index]!)?.name ?? 'Oyuncu'} ile yer değiştir`
                : target!.kind === 'empty'
                  ? `${(target!.side === 'A' ? match.teamA : match.teamB).name} takımına geç`
                  : target!.kind === 'none'
                    ? 'Bir oyuncunun üstüne bırak'
                    : '')}
          </span>
        </span>
      )}
      <TeamTag name={match.teamB.name} color={match.teamB.color} pos="top" />
      <TeamTag name={match.teamA.name} color={match.teamA.color} pos="bottom" />
    </div>
  )
}

/** Sahadaki oyuncu işareti: forma, daire, mini kart ya da isim etiketi */
function PlayerMark({ display, name, label, initials: ini, color, card, ring }: { display: PitchDisplay; name: string; label: string | number; initials: string; color: string; card?: number; ring: string }) {
  const ink = color === '#f8fafc' ? '#111' : '#fff'
  if (display === 'shirt')
    return (
      <span className={`block rounded-full ${ring}`}>
        <Shirt color={color} ink={ink} label={label} size={48} />
      </span>
    )
  if (display === 'card') {
    const tier = cardTier(card ?? null)
    return (
      <span
        className={`flex h-[clamp(44px,12cqw,58px)] w-[clamp(34px,9.5cqw,46px)] flex-col items-center justify-center shadow-lg ${ring}`}
        style={{ background: tier.bg, color: tier.ink, borderTop: `3px solid ${color}` }}
      >
        <span className="font-display text-[clamp(13px,3.6cqw,17px)]">{card ?? '–'}</span>
        <span className="mt-0.5 text-[9px] font-extrabold">{ini}</span>
      </span>
    )
  }
  if (display === 'pill')
    return (
      <span className={`flex items-center gap-1 whitespace-nowrap py-0.5 pl-0.5 pr-2 text-[clamp(11px,3cqw,13px)] font-extrabold shadow-lg ${ring}`} style={{ background: color, color: ink }}>
        <b className="grid h-5 min-w-5 place-items-center bg-black/25 px-0.5 text-[10px]">{label}</b>
        {shortName(name)}
      </span>
    )
  return (
    <span
      className={`grid size-[clamp(36px,9.5cqw,52px)] place-items-center rounded-full border-2 border-white/90 text-[clamp(13px,3.6cqw,18px)] font-bold shadow-lg ${ring}`}
      style={{ background: color, color: ink }}
    >
      {ini}
    </span>
  )
}

function TeamTag({ name, color, pos }: { name: string; color: string; pos: 'top' | 'bottom' }) {
  return (
    <span className={`pointer-events-none absolute left-2 ${pos === 'top' ? 'top-2' : 'bottom-2'} flex items-center gap-1.5 rounded-full bg-black/40 px-2 py-0.5 text-[11px] font-semibold text-white`}>
      <span className="h-2 w-2 rounded-full" style={{ background: color }} />
      {name}
    </span>
  )
}

function PitchLines({ strong }: { strong?: boolean }) {
  return (
    <svg viewBox="0 0 68 105" className="pointer-events-none absolute inset-0 h-full w-full" preserveAspectRatio="none" aria-hidden>
      <g fill="none" stroke={strong ? 'rgba(255,255,255,.8)' : 'rgba(255,255,255,.55)'} strokeWidth={strong ? '.5' : '.4'}>
        <rect x="2" y="2" width="64" height="101" />
        <line x1="2" y1="52.5" x2="66" y2="52.5" />
        <circle cx="34" cy="52.5" r="9.15" />
        <rect x="13.85" y="2" width="40.3" height="16.5" />
        <rect x="24.85" y="2" width="18.3" height="5.5" />
        <rect x="13.85" y="86.5" width="40.3" height="16.5" />
        <rect x="24.85" y="97.5" width="18.3" height="5.5" />
        <path d="M26.7 18.5 a9.15 9.15 0 0 0 14.6 0" />
        <path d="M26.7 86.5 a9.15 9.15 0 0 1 14.6 0" />
      </g>
      <g fill="rgba(255,255,255,.6)">
        <circle cx="34" cy="52.5" r=".6" />
        <circle cx="34" cy="13" r=".5" />
        <circle cx="34" cy="92" r=".5" />
      </g>
    </svg>
  )
}
