import { Link } from 'react-router-dom'
import { GENERAL_START, GENERAL_WEIGHT } from '../lib/rating'
import type { GeneralStep } from '../lib/stats'
import { fmtGeneral, formatShortDate, ratingColor } from '../lib/utils'

const signed = (d: number) => (d >= 0.005 ? `+${d.toFixed(2)}` : d <= -0.005 ? `−${Math.abs(d).toFixed(2)}` : '0')
const tone = (d: number) => (d >= 0.005 ? 'text-green-700' : d <= -0.005 ? 'text-red-700' : 'text-muted')

/** Genel rating gelişimi: başlangıç, her maçtan sonraki değişim */
export default function RatingHistoryCard({ steps, current, self }: { steps: GeneralStep[]; current: number; self?: boolean }) {
  const total = current - GENERAL_START
  const recent = [...steps].reverse()
  return (
    <div className="card space-y-3 p-4">
      <h2 className="font-bold">Rating gelişimi</h2>
      <div className="flex items-center gap-3 rounded-xl border border-line bg-surface-2/50 p-3">
        <span className="grid h-12 min-w-14 shrink-0 place-items-center rounded-xl px-2 text-xl font-black text-white tabular-nums" style={{ background: ratingColor(current) }}>
          {fmtGeneral(current)}
        </span>
        <div className="text-xs text-muted">
          <div className="flex items-center gap-1.5">
            <b className="text-sm text-ink">Genel rating</b>
            <span className={`text-xs font-bold ${tone(total)}`}>{signed(total)}</span>
          </div>
          <div>
            Başlangıç {fmtGeneral(GENERAL_START)} · {steps.length} maç
          </div>
        </div>
      </div>

      {steps.length === 0 ? (
        <p className="text-sm text-muted">{self ? 'İlk maçının' : 'İlk maçın'} oyları açılınca genel rating değişmeye başlar.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wide text-muted">
                <th className="py-1.5 pr-2 font-semibold">Maç</th>
                <th className="px-2 py-1.5 text-center font-semibold">Maç puanı</th>
                <th className="px-2 py-1.5 text-center font-semibold">Önce</th>
                <th className="py-1.5 pl-2 text-right font-semibold">Sonra</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {recent.map((s) => (
                <tr key={s.match.id}>
                  <td className="py-2 pr-2">
                    <Link to={`/mac/${s.match.id}`} className="hover:underline">
                      <span className="font-semibold">{formatShortDate(s.match.date)}</span>
                      <span className="block truncate text-[11px] text-muted">{s.match.teamA.name} – {s.match.teamB.name}</span>
                    </Link>
                  </td>
                  <td className="px-2 py-2 text-center">
                    <span className="rounded-md px-1.5 py-0.5 text-xs font-bold text-white" style={{ background: ratingColor(s.matchRating) }}>{s.matchRating.toFixed(1)}</span>
                  </td>
                  <td className="px-2 py-2 text-center text-muted">{s.before.toFixed(2)}</td>
                  <td className="py-2 pl-2 text-right">
                    <b>{s.after.toFixed(2)}</b> <span className={`text-xs font-semibold ${tone(s.after - s.before)}`}>{signed(s.after - s.before)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-[11px] leading-relaxed text-muted">
        Her maçtan sonra: yeni = eski + %{Math.round(GENERAL_WEIGHT * 100)} × (maç puanı − eski). Maç puanı, maç sayfasında görünen puandır (min-max düzeltilmiş, bonuslu).
      </p>
    </div>
  )
}
