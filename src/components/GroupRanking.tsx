import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../store/StoreContext'
import { membersOf } from '../lib/groups'
import { generalRating, playerSummary } from '../lib/stats'
import { fmtGeneral, formatShortDate, ratingColor } from '../lib/utils'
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
        <button type="button" onClick={() => click(k)} title={`${title} · sırala`} className={`inline-flex items-center gap-0.5 uppercase tracking-wide hover:text-ink ${on ? 'text-ink' : ''}`}>
          {label}
          <span className="w-2 text-[9px]">{on ? (sort.dir < 0 ? '▼' : '▲') : ''}</span>
        </button>
      </th>
    )
  }
  const rankCls = (i: number) =>
    i === 0 ? 'bg-[#c99a35] text-white' : i === 1 ? 'bg-[#8a94a3] text-white' : i === 2 ? 'bg-[#b06a3b] text-white' : 'text-ink'

  return (
    <div className="space-y-2">
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm tabular-nums">
          <thead>
            <tr className="bg-surface-2 text-[11px] text-muted">
              <th scope="col" className="sticky left-0 z-20 w-10 min-w-10 bg-surface-2 px-2 py-2.5 font-semibold">#</th>
              <th scope="col" className="sticky left-10 z-20 w-5 min-w-5 bg-surface-2 px-0 py-2.5" aria-label="Eğilim" />
              <Th k="n" label="Oyuncu" title="İsim" className="sticky left-[3.75rem] z-20 bg-surface-2 text-left shadow-[4px_0_6px_-4px_rgba(15,23,42,.18)]" />
              {COLS.map((c) => (
                <Th key={c.key} k={c.key} label={c.label} title={c.title} className="text-center" />
              ))}
              <th scope="col" className="px-2 py-2.5 text-center font-semibold uppercase tracking-wide">Son 5</th>
              <Th k="rating" label="Rating" title="Genel rating" className="text-center" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {sorted.map((r, i) => (
              <tr
                key={r.id}
                className={`${r.id === me ? 'bg-blue-50' : ''} ${r.played ? '' : 'text-muted opacity-50 grayscale'}`}
                title={r.played ? undefined : 'Henüz bu grupta maç yapmadı'}
              >
                <td className={`sticky left-0 z-10 w-10 min-w-10 px-2 py-2 text-center ${r.id === me ? 'bg-blue-50' : 'bg-surface'}`}>
                  {r.played ? (
                    <span className={`inline-grid h-6 min-w-6 place-items-center rounded-md px-1 text-xs font-extrabold ${rankCls(i)}`}>{i + 1}</span>
                  ) : (
                    <span className="text-xs">–</span>
                  )}
                </td>
                <td className={`sticky left-10 z-10 w-5 min-w-5 px-0 py-2 text-center text-xs font-black ${r.id === me ? 'bg-blue-50' : 'bg-surface'}`}>
                  {r.trend > 0.005 ? (
                    <span className="text-green-600" title={`Son maçta +${r.trend.toFixed(2)}`}>▲</span>
                  ) : r.trend < -0.005 ? (
                    <span className="text-red-600" title={`Son maçta −${Math.abs(r.trend).toFixed(2)}`}>▼</span>
                  ) : (
                    <span className="text-slate-400">–</span>
                  )}
                </td>
                {/* Sıra, eğilim ve isim sütunları yana kaydırırken sabit kalır (telefon) */}
                <td className={`sticky left-[3.75rem] z-10 px-2 py-2 shadow-[4px_0_6px_-4px_rgba(15,23,42,.18)] ${r.id === me ? 'bg-blue-50' : 'bg-surface'}`}>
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
                  <span className="inline-grid h-7 min-w-11 place-items-center rounded-md px-1.5 text-sm font-extrabold text-white" style={{ background: ratingColor(r.rating) }}>
                    {fmtGeneral(r.rating)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="px-1 text-[11px] leading-relaxed text-muted">
        O/G/B/M, gol ve asist bu grubun maçlarından. Son 5: bu gruptaki son 5 maç puanı; çubuğun boyu ve rengi puanı gösterir. Rating: genel rating (herkes 7.2 ile başlar). Bu grupta henüz maç yapmamış olanlar soluk görünür ve ilk maçlarına kadar listenin sonunda kalır. Ok, son maçta genel ratingin yükselip düştüğünü gösterir. Sütun başlığına tıklayınca sıralanır, tekrar tıklayınca yön değişir.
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
        <span key={`e${i}`} className="h-1 w-2 rounded-sm bg-line" aria-hidden />
      ))}
      {items.map((it) => (
        <span key={it.id} className="group relative flex h-full items-end" tabIndex={0} aria-label={`${formatShortDate(it.date)} ${it.label}: ${it.rating.toFixed(1)}`}>
          <span
            className="block w-2 rounded-t-[3px] rounded-b-[1px]"
            style={{ background: ratingColor(it.rating), height: `${Math.round(6 + Math.max(0, Math.min(1, (it.rating - 4) / 6)) * 22)}px` }}
          />
          <span className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-1.5 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2 py-1 text-center text-[11px] font-semibold text-white shadow-lg group-hover:block group-focus:block">
            <span className="block text-sm font-extrabold" style={{ color: ratingColor(it.rating) }}>{it.rating.toFixed(1)}</span>
            {formatShortDate(it.date)} · {it.label}
          </span>
        </span>
      ))}
    </div>
  )
}
