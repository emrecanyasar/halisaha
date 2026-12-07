import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../store/StoreContext'
import { membersOf } from '../lib/groups'
import { generalRating, playerSummary } from '../lib/stats'
import { fmtGeneral, fmtGeneralDelta, fmtMatch, formatShortDate, ratingColor } from '../lib/utils'
import type { AppData, Group } from '../types'
import { Avatar } from './ui'

type Key = 'n' | 'mp' | 'w' | 'd' | 'l' | 'g' | 'a' | 'rating'
const COLS: { key: 'mp' | 'w' | 'd' | 'l' | 'g' | 'a'; label: string; title: string }[] = [
  { key: 'mp', label: 'O', title: 'Oynanan maç' },
  { key: 'w', label: 'G', title: 'Galibiyet' },
  { key: 'd', label: 'B', title: 'Beraberlik' },
  { key: 'l', label: 'M', title: 'Mağlubiyet' },
  { key: 'g', label: 'Gol', title: 'Gol' },
  { key: 'a', label: 'Ast', title: 'Asist' },
]

/** Telefonda sıralama ölçütü çipleri */
const MOBILE_SORTS: { key: Key; label: string }[] = [
  { key: 'rating', label: 'Güç' },
  { key: 'g', label: 'Gol' },
  { key: 'a', label: 'Asist' },
  { key: 'w', label: 'Galibiyet' },
]

interface Row {
  id: string
  name: string
  position: string
  mp: number
  w: number
  d: number
  l: number
  g: number
  a: number
  rating: number
  /** Son maçtaki genel rating değişimi */
  trend: number
  last5: { id: string; date: string; label: string; rating: number }[]
  /** Bu grupta puanı açılmış en az bir maçı var mı? Yoksa listenin sonunda soluk görünür */
  played: boolean
}

/** Grup sıralaması: istatistikler bu grubun maçlarından; genel rating tüm gruplardan (kimlik) */
export default function GroupRanking({ group }: { group: Group }) {
  const { data } = useStore()
  const me = data.currentUserId
  const [sort, setSort] = useState<{ key: Key; dir: 1 | -1 }>({ key: 'rating', dir: -1 })

  const rows = useMemo<Row[]>(() => {
    const ids = new Set(data.matches.filter((m) => m.groupId === group.id).map((m) => m.id))
    const scoped: AppData = { ...data, matches: data.matches.filter((m) => ids.has(m.id)), votes: data.votes.filter((v) => ids.has(v.matchId)) }
    return membersOf(data, group).map((p) => {
      const s = playerSummary(scoped, p)
      const g = generalRating(data, p.id)
      const last = g.steps[g.steps.length - 1]
      const groupSteps = g.steps.filter((st) => ids.has(st.match.id))
      return {
        played: groupSteps.length > 0,
        id: p.id,
        name: p.name,
        position: p.position,
        mp: s.matches,
        w: s.wins,
        d: s.draws,
        l: s.losses,
        g: s.goals,
        a: s.assists,
        rating: g.current,
        trend: last ? last.after - last.before : 0,
        last5: groupSteps
          .slice(-5)
          .map((st) => ({ id: st.match.id, date: st.match.date, label: `${st.match.teamA.name} – ${st.match.teamB.name}`, rating: st.matchRating })),
      }
    })
  }, [data, group])

  const sorted = useMemo(() => {
    const { key, dir } = sort
    return [...rows].sort((x, y) => {
      // Maç oynamamış olanlar, sıralama ne olursa olsun sonda
      if (x.played !== y.played) return x.played ? -1 : 1
      const c = key === 'n' ? x.name.localeCompare(y.name, 'tr') : x[key] - y[key]
      return c * dir || y.rating - x.rating || x.name.localeCompare(y.name, 'tr')
    })
  }, [rows, sort])

  const click = (key: Key) => setSort((s) => (s.key === key ? { key, dir: (s.dir * -1) as 1 | -1 } : { key, dir: key === 'n' ? 1 : -1 }))
  const Th = ({ k, label, title, className = '' }: { k: Key; label: string; title: string; className?: string }) => {
    const on = sort.key === k
    return (
      <th
        scope="col"
        aria-sort={on ? (sort.dir < 0 ? 'descending' : 'ascending') : 'none'}
        className={`px-2 py-2.5 font-semibold ${className}`}
      >
        <button type="button" onClick={() => click(k)} title={`${title} · sırala`} className={`inline-flex items-center gap-0.5 font-extrabold uppercase hover:text-ink ${on ? 'text-ink' : ''}`}>
          {label}
          <span className="w-2 text-[9px]">{on ? (sort.dir < 0 ? '▼' : '▲') : ''}</span>
        </button>
      </th>
    )
  }
  const rankCls = (i: number) =>
    i === 0 ? 'bg-[#c99a35] text-black' : i === 1 ? 'bg-[#8a94a3] text-black' : i === 2 ? 'on-media bg-[#b06a3b] text-white' : 'text-ink'

  return (
    <div className="space-y-2">
      {/* Telefon: ölçüt çipleri + oyuncu kartları (tasarım GS-B) */}
      <div className="lg:hidden">
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-3" role="radiogroup" aria-label="Sıralama ölçütü">
          {MOBILE_SORTS.map((o) => (
            <button
              key={o.key}
              role="radio"
              aria-checked={sort.key === o.key}
              onClick={() => setSort({ key: o.key, dir: -1 })}
              className={`h-9 shrink-0 px-3 text-[11px] font-extrabold uppercase tracking-[0.1em] ${sort.key === o.key ? 'bg-brand text-black' : 'border border-white/20 text-white/80'}`}
            >
              {o.label}
            </button>
          ))}
        </div>
        <div className="space-y-1.5">
          {sorted.map((r, i) => (
            <Link
              key={r.id}
              to={`/oyuncu/${r.id}`}
              className={`flex items-center gap-2.5 border bg-surface px-3 py-2.5 ${r.id === me ? 'border-brand' : 'border-line'} ${r.played ? '' : 'opacity-40'}`}
            >
              {r.played ? (
                <span className={`inline-grid h-6 min-w-6 shrink-0 place-items-center px-1 text-xs font-black ${rankCls(i)}`}>{i + 1}</span>
              ) : (
                <span className="w-6 shrink-0 text-center text-xs">–</span>
              )}
              <Avatar player={data.players.find((p) => p.id === r.id)} size={30} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-1.5">
                  <b className="truncate text-[13px]">{r.name}</b>
                  {r.id === me && <span className="shrink-0 text-[10px] font-bold text-brand">(sen)</span>}
                  <span className="shrink-0 text-[10px] font-bold text-muted">{r.position}</span>
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-muted">
                  {r.mp} maç · {r.w}G · {r.g} gol · {r.a} ast
                </span>
              </span>
              <span className="font-display text-[26px] tabular-nums" style={{ color: ratingColor(r.rating) }}>
                {fmtGeneral(r.rating)}
              </span>
            </Link>
          ))}
        </div>
      </div>

      <div className="hidden overflow-x-auto border border-line bg-surface lg:block">
        <table className="w-full min-w-[640px] text-sm tabular-nums">
          <thead>
            <tr className="bg-surface-2 text-[10px] tracking-[0.12em] text-muted">
              <th scope="col" className="sticky left-0 z-20 w-10 min-w-10 bg-surface-2 px-2 py-2.5 font-semibold">#</th>
              <th scope="col" className="sticky left-10 z-20 w-5 min-w-5 bg-surface-2 px-0 py-2.5" aria-label="Eğilim" />
              <Th k="n" label="Oyuncu" title="İsim" className="sticky left-[3.75rem] z-20 bg-surface-2 text-left shadow-[4px_0_6px_-4px_rgba(0,0,0,.6)]" />
              {COLS.map((c) => (
                <Th key={c.key} k={c.key} label={c.label} title={c.title} className="text-center" />
              ))}
              <th scope="col" className="px-2 py-2.5 text-center font-extrabold uppercase">Son 5</th>
              <Th k="rating" label="Rating" title="Genel rating" className="text-center" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {sorted.map((r, i) => (
              <tr
                key={r.id}
                className={`${r.id === me ? 'bg-[color-mix(in_srgb,var(--color-brand)_14%,var(--color-surface))]' : ''} ${r.played ? '' : 'text-muted opacity-50 grayscale'}`}
                title={r.played ? undefined : 'Henüz bu grupta maç yapmadı'}
              >
                <td className={`sticky left-0 z-10 w-10 min-w-10 px-2 py-2 text-center ${r.id === me ? 'bg-[color-mix(in_srgb,var(--color-brand)_14%,var(--color-surface))]' : 'bg-surface'}`}>
                  {r.played ? (
                    <span className={`inline-grid h-6 min-w-6 place-items-center rounded-md px-1 text-xs font-extrabold ${rankCls(i)}`}>{i + 1}</span>
                  ) : (
                    <span className="text-xs">–</span>
                  )}
                </td>
                <td className={`sticky left-10 z-10 w-5 min-w-5 px-0 py-2 text-center text-xs font-black ${r.id === me ? 'bg-[color-mix(in_srgb,var(--color-brand)_14%,var(--color-surface))]' : 'bg-surface'}`}>
                  {r.trend > 0.005 ? (
                    <span className="text-brand" title={`Son maçta ${fmtGeneralDelta(r.trend)}`}>▲</span>
                  ) : r.trend < -0.005 ? (
                    <span className="text-red-500" title={`Son maçta ${fmtGeneralDelta(r.trend)}`}>▼</span>
                  ) : (
                    <span className="text-white/25">–</span>
                  )}
                </td>
                {/* Sıra, eğilim ve isim sütunları yana kaydırırken sabit kalır (telefon) */}
                <td className={`sticky left-[3.75rem] z-10 px-2 py-2 shadow-[4px_0_6px_-4px_rgba(0,0,0,.6)] ${r.id === me ? 'bg-[color-mix(in_srgb,var(--color-brand)_14%,var(--color-surface))]' : 'bg-surface'}`}>
                  <Link to={`/oyuncu/${r.id}`} className="flex items-center gap-2 font-semibold hover:underline">
                    <Avatar player={data.players.find((p) => p.id === r.id)} size={26} />
                    <span className="max-w-24 truncate sm:max-w-40">{r.name}</span>
                    <span className="text-[10px] font-bold text-muted">{r.position}</span>
                  </Link>
                </td>
                {COLS.map((c) => (
                  <td key={c.key} className={`px-2 py-2 text-center ${c.key === 'mp' || c.key === 'g' ? 'font-bold' : ''} ${r[c.key] === 0 ? 'text-muted' : ''}`}>
                    {r[c.key]}
                  </td>
                ))}
                <td className="px-2 py-2">
                  <Last5 items={r.last5} />
                </td>
                <td className="px-2 py-2 text-center">
                  <span className="on-media inline-grid h-7 min-w-11 place-items-center px-1.5 text-sm font-black text-white" style={{ background: ratingColor(r.rating) }}>
                    {fmtGeneral(r.rating)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hidden px-1 text-[11px] leading-relaxed text-muted lg:block">
        O/G/B/M, gol ve asist bu grubun maçlarından. Son 5: bu gruptaki son 5 maç puanı; çubuğun boyu ve rengi puanı gösterir. Rating: genel güç, 100 üzerinden (herkes 72 ile başlar). Bu grupta henüz maç yapmamış olanlar soluk görünür ve ilk maçlarına kadar listenin sonunda kalır. Ok, son maçta genel ratingin yükselip düştüğünü gösterir. Sütun başlığına tıklayınca sıralanır, tekrar tıklayınca yön değişir.
      </p>
    </div>
  )
}

/** Son 5 maç: puana göre renkli ve boylu çubuklar; üzerine gelince ya da dokununca puan */
function Last5({ items }: { items: Row['last5'] }) {
  const empty = Math.max(0, 5 - items.length)
  return (
    <div className="flex h-7 items-end justify-center gap-[3px]">
      {Array.from({ length: empty }, (_, i) => (
        <span key={`e${i}`} className="h-1 w-2 rounded-sm bg-surface-2" aria-hidden />
      ))}
      {items.map((it) => (
        <span key={it.id} className="group relative flex h-full items-end" tabIndex={0} aria-label={`${formatShortDate(it.date)} ${it.label}: ${fmtMatch(it.rating)}`}>
          <span
            className="block w-2 rounded-t-[3px] rounded-b-[1px]"
            style={{ background: ratingColor(it.rating), height: `${Math.round(6 + Math.max(0, Math.min(1, (it.rating - 4) / 6)) * 22)}px` }}
          />
          <span className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-1.5 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2 py-1 text-center text-[11px] font-semibold text-white shadow-lg group-hover:block group-focus:block">
            <span className="block text-sm font-extrabold" style={{ color: ratingColor(it.rating) }}>{fmtMatch(it.rating)}</span>
            {formatShortDate(it.date)} · {it.label}
          </span>
        </span>
      ))}
    </div>
  )
}
