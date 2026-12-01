import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent, type RefObject } from 'react'
import type { Match, PitchPos, Player, TeamSide } from '../types'
import { clamp, formatDayHeader, initials, ratingColor } from '../lib/utils'
import { dropTargetOf, slotPos } from '../lib/pitch'

/**
 * Stadyum gecesi sahası: yandan, orta açıdan perspektif; A takımı solda, B sağda.
 * Kadro verisi bugünkü dikey saha koordinatlarında tutulur (x: genişlik, y: uzunluk, A alt yarı);
 * burada yatay gösterime çevrilir: yatay X = 100 − y, yatay Y = x.
 * Sahne 960 px genişlikte çizilir ve bulunduğu alana göre ölçeklenir.
 */

const DW = 960 // sahne tasarım genişliği
const W = 900, H = 420 // saha düzlemi
const TILT = 50
const COS = Math.cos((TILT * Math.PI) / 180)
const MIN_SCALE = 0.6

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
}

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
  const X = (h[0]! * clientX + h[1]! * clientY + h[2]!) / d // yatay: 0 sol kale → 100 sağ kale
  const Y = (h[3]! * clientX + h[4]! * clientY + h[5]!) / d // yatay: 0 uzak kenar → 100 yakın kenar
  return { x: clamp(Y, 5, 95), y: clamp(100 - X, 4, 96) }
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

const shortName = (name: string) => (name.length <= 12 ? name : name.split(' ')[0]!)
const DRAG_THRESHOLD = 6

interface DragState {
  key: string
  side: TeamSide
  index: number
  startX: number
  startY: number
  moved: boolean
  pos: PitchPos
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

export default function StadiumPitch({ match, players, editable, onSlotClick, onMove, pitchRef, highlight, generals, ratings, mvpId, goalsBy, assistsBy }: Props) {
  const innerRef = useRef<HTMLDivElement>(null)
  const plane = pitchRef ?? innerRef
  const wrapRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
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
      // Telefonda çok küçülmesin: en az %60; sığmazsa yana kayar
      setScale(Math.max(MIN_SCALE, wrapRef.current.clientWidth / DW))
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
    return vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1) : null
  }

  const onDown = (e: RPointerEvent, side: TeamSide, index: number, current: PitchPos, filled: boolean) => {
    if (!editable) return
    if (filled) (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
    update({ key: `${side}-${index}`, side, index, startX: e.clientX, startY: e.clientY, moved: false, pos: current })
  }
  const onPointerMove = (e: RPointerEvent) => {
    const d = dragRef.current
    if (!d || !plane.current) return
    const team = d.side === 'A' ? match.teamA : match.teamB
    if (!team.slots[d.index]) return
    const moved = d.moved || Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > DRAG_THRESHOLD
    if (!moved) return
    update({ ...d, moved, pos: toStadiumPercent(plane.current, e.clientX, e.clientY) })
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

  const TeamName = ({ side, right }: { side: TeamSide; right?: boolean }) => {
    const team = side === 'A' ? match.teamA : match.teamB
    const avg = avgOf(side)
    const sw = <i className="inline-block h-3.5 w-3.5 rounded-[3px] border border-white/35" style={{ background: team.color }} />
    const av = avg && (
      <span className="rounded-full bg-white/15 px-1.5 font-sans text-[11px] font-extrabold tracking-normal" title={finished ? 'Ortalama maç puanı' : 'Ortalama genel rating'}>
        {avg}
      </span>
    )
    return (
      <span className="flex items-center gap-2 text-[17px] font-bold uppercase tracking-wide">
        {right ? <>{av}{team.name}{sw}</> : <>{sw}{team.name}{av}</>}
      </span>
    )
  }

  const goalList = (side: TeamSide) =>
    (side === 'A' ? match.teamA : match.teamB).slots
      .filter((id): id is string => !!id && ((goalsBy?.get(id) ?? 0) > 0 || (assistsBy?.get(id) ?? 0) > 0))
      .sort((a, b) => (goalsBy?.get(b) ?? 0) - (goalsBy?.get(a) ?? 0) || (assistsBy?.get(b) ?? 0) - (assistsBy?.get(a) ?? 0))

  const lift = Math.round(H * (1 - COS) - 10)
  return (
    <div ref={wrapRef} className="relative overflow-x-auto overflow-y-hidden rounded-2xl" style={{ height: stageH * scale }}>
      <div className="relative" style={{ width: DW * scale, height: stageH * scale }}>
      <div
        ref={stageRef}
        className="absolute left-0 top-0 select-none overflow-hidden text-white"
        style={{ width: DW, transform: `scale(${scale})`, transformOrigin: '0 0', background: 'radial-gradient(120% 70% at 50% 0%, #1e3a8a 0%, #0b1530 55%, #050a18 100%)' }}
      >
        {/* tribün ve ışıklar */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-44" style={{ background: 'repeating-linear-gradient(90deg, rgba(255,255,255,.05) 0 3px, transparent 3px 9px), linear-gradient(180deg, rgba(255,255,255,.06), transparent)' }} />
        <span className="pointer-events-none absolute -top-12 left-[7%] h-52 w-52" style={{ background: 'radial-gradient(circle, rgba(255,255,240,.55), transparent 65%)' }} />
        <span className="pointer-events-none absolute -top-12 right-[7%] h-52 w-52" style={{ background: 'radial-gradient(circle, rgba(255,255,240,.55), transparent 65%)' }} />

        {/* ışıklı tabela */}
        <div className="relative z-10 mx-auto mt-3.5 flex w-max items-center gap-5 rounded-xl border border-white/10 px-4 py-2 shadow-[0_10px_30px_rgba(0,0,0,.5)]" style={{ background: 'linear-gradient(180deg, #0b1220, #050a14)', fontFamily: '"Oswald", "Arial Narrow", "Roboto Condensed", "Inter", system-ui, sans-serif' }}>
          <TeamName side="A" />
          <div className="min-w-32 text-center">
            {finished ? (
              <div className="text-[32px] leading-none text-amber-200 [text-shadow:0_0_12px_rgba(253,230,138,.5)]">{scoreA} – {scoreB}</div>
            ) : (
              <div className="text-[22px] leading-none text-emerald-200 [text-shadow:0_0_10px_rgba(167,243,208,.45)]">{match.time}</div>
            )}
            <small className="mt-1 block font-sans text-[10px] uppercase tracking-[.12em] text-white/65">
              {finished ? `Maç sonu · ${formatDayHeader(match.date)}` : `${formatDayHeader(match.date)} · ${match.playersPerSide}v${match.playersPerSide}`}
            </small>
            {!finished && match.venue && <small className="block font-sans text-[10px] uppercase tracking-[.12em] text-white/65">{match.venue}</small>}
          </div>
          <TeamName side="B" right />
        </div>

        {/* saha */}
        <div className="relative mt-12" style={{ perspective: 1100, perspectiveOrigin: '50% 0%', height: Math.round(H * COS + 120) }}>
          <div
            ref={plane}
            className="relative mx-auto"
            style={{ width: W, height: H, transformStyle: 'preserve-3d', transformOrigin: '50% 100%', transform: `translateY(${-lift}px) rotateX(${TILT}deg)` }}
          >
            <div className={`absolute inset-0 overflow-hidden rounded-md shadow-[0_30px_60px_rgba(0,0,0,.45)] ${highlight ? 'ring-[6px] ring-amber-300/70' : ''}`}>
              <PitchSvg />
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
                  <div key={key} className="absolute" style={{ left: `${100 - at.y}%`, top: `${at.x}%`, transformStyle: 'preserve-3d', zIndex: dragging ? 30 : Math.round(at.x) }}>
                    <span className="absolute h-[11px] w-9 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/40 blur-[2px]" />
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
                      style={{ transform: `translateX(-50%) rotateX(${-TILT}deg)`, transformOrigin: '50% 100%' }}
                    >
                      {p ? (
                        <span
                          className={`relative grid h-[45px] w-12 place-items-center transition-transform ${dragging ? 'scale-110' : ''} ${isTarget ? 'scale-110' : ''} ${dragging && crossing ? 'opacity-60' : ''}`}
                          style={{ color: light ? '#0f172a' : '#fff' }}
                        >
                          <Jersey fill={team.color} light={light} />
                          {isTarget && <span className="absolute -inset-1 rounded-full ring-4 ring-amber-300" />}
                          <b className="relative mt-1 text-[15px]" style={{ fontFamily: '"Oswald", "Arial Narrow", "Roboto Condensed", "Inter", system-ui, sans-serif' }}>{p.number || initials(p.name)}</b>
                          {(gen ?? r) != null && (
                            <span className="absolute -right-2.5 bottom-0.5 rounded px-1 text-[9px] font-black leading-[1.35] text-white" style={{ background: ratingColor((gen ?? r)!) }}>
                              {(gen ?? r)!.toFixed(1)}
                            </span>
                          )}
                          {mvpId && pid === mvpId && (
                            <span className="absolute -right-2 -top-2.5 grid h-[18px] w-[18px] place-items-center rounded-full bg-amber-500 text-[10px] shadow-[0_0_10px_rgba(245,158,11,.8)]" title="Maçın oyuncusu">★</span>
                          )}
                        </span>
                      ) : (
                        <span className={`grid h-10 w-10 place-items-center rounded-full border-2 border-dashed text-lg ${isTarget ? 'border-amber-300 bg-amber-300/30' : 'border-white/60 bg-black/25'}`}>+</span>
                      )}
                      <span className="mt-0.5 whitespace-nowrap rounded-[5px] bg-white px-1.5 py-px text-[10px] font-extrabold text-slate-900 shadow">
                        {p ? shortName(p.name) : editable ? 'Ekle' : 'Boş'}
                      </span>
                      {(g > 0 || a > 0) && (
                        <span className="mt-0.5 flex gap-0.5 text-[9.5px] font-black">
                          {g > 0 && <span className="rounded bg-slate-900/85 px-1 leading-[1.5]">⚽{g > 1 ? ` ${g}` : ''}</span>}
                          {a > 0 && <span className="rounded bg-slate-900/85 px-1 leading-[1.5]">A{a > 1 ? ` ${a}` : ''}</span>}
                        </span>
                      )}
                    </div>
                  </div>
                )
              })
            })}
          </div>
        </div>

        {/* maç sonu: gol ve asistler, her takım kendi tarafında */}
        {finished && (goalsBy?.size || assistsBy?.size) ? (
          <div className="relative z-10 grid grid-cols-2 gap-6 px-6 pb-4 text-xs">
            {(['A', 'B'] as const).map((side) => (
              <div key={side} className={`flex flex-col gap-0.5 ${side === 'B' ? 'items-end text-right' : ''}`}>
                <h5 className="mb-0.5 text-[10px] font-semibold uppercase tracking-[.12em] text-white/55">{(side === 'A' ? match.teamA : match.teamB).name} · gol ve asist</h5>
                {goalList(side).map((id) => (
                  <span key={id} className="flex items-center gap-1.5 text-white/90">
                    <b className="font-extrabold">{players.get(id)?.name ?? '?'}</b>
                    {(goalsBy?.get(id) ?? 0) > 0 && <span>⚽{(goalsBy?.get(id) ?? 0) > 1 ? ` ${goalsBy?.get(id)}` : ''}</span>}
                    {(assistsBy?.get(id) ?? 0) > 0 && <small className="font-bold text-white/65">A{(assistsBy?.get(id) ?? 0) > 1 ? ` ${assistsBy?.get(id)}` : ''}</small>}
                  </span>
                ))}
                {goalList(side).length === 0 && <span className="text-white/50">—</span>}
              </div>
            ))}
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
