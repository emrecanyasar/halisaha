import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useGroupAccess, useStore } from '../store/StoreContext'
import { EmptyState, PageHeader } from '../components/ui'
import type { TeamSide } from '../types'

/** Yönetici maçı bitirir ya da skoru düzeltir. Golcüler ve asistler oyuncuların bildirimiyle gelir. */
export default function ResultPage() {
  const { id } = useParams()
  const store = useStore()
  const nav = useNavigate()
  const match = store.data.matches.find((m) => m.id === id)
  const [score, setScore] = useState({
    A: match?.goals.filter((g) => g.team === 'A').length ?? 0,
    B: match?.goals.filter((g) => g.team === 'B').length ?? 0,
  })
  const { canEdit } = useGroupAccess(match?.groupId)
  // Oylama süresi (saat); null = süresiz (herkes oy verince ya da yönetici kapatınca)
  const [hours, setHours] = useState<number | null>(24)

  if (!match) return <EmptyState title="Maç bulunamadı" />
  if (!canEdit)
    return (
      <div className="p-4">
        <PageHeader title="Skor" />
        <EmptyState title="Bu maçı sadece grup yöneticileri düzenleyebilir" />
      </div>
    )
  const finished = match.status === 'finished'
  const change = (side: TeamSide, d: number) => setScore((s) => ({ ...s, [side]: Math.max(0, Math.min(40, s[side] + d)) }))
  const changed = score.A !== match.goals.filter((g) => g.team === 'A').length || score.B !== match.goals.filter((g) => g.team === 'B').length

  const save = () => {
    if (finished) store.setScore(match.id, score.A, score.B)
    else store.finishMatch(match.id, score.A, score.B, hours)
    nav(`/mac/${match.id}`, { replace: true })
  }

  return (
    <div className="lg:max-w-2xl">
      <PageHeader title={finished ? 'Skoru düzenle' : 'Maçı bitir'} />
      <div className="space-y-4 px-4 lg:px-0">
        <div className="card grid grid-cols-2 divide-x divide-line">
          {(['A', 'B'] as const).map((side) => {
            const team = side === 'A' ? match.teamA : match.teamB
            return (
              <div key={side} className="flex flex-col items-center gap-3 p-4">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <span className="h-3 w-3 rounded-sm" style={{ background: team.color }} /> {team.name}
                </div>
                <div className="flex items-center gap-4">
                  <button className="grid h-11 w-11 place-items-center rounded-full bg-surface-2 text-xl" onClick={() => change(side, -1)} aria-label={`${team.name} gol azalt`}>−</button>
                  <span className="w-10 text-center text-4xl font-extrabold tabular-nums">{score[side]}</span>
                  <button className="grid h-11 w-11 place-items-center rounded-full bg-brand text-xl text-white" onClick={() => change(side, 1)} aria-label={`${team.name} gol ekle`}>+</button>
                </div>
              </div>
            )
          })}
        </div>

        {!finished && (
          <div className="card space-y-2 p-4">
            <div className="text-sm font-bold">Oylama süresi</div>
            <div className="flex flex-wrap gap-1.5">
              {([[6, '6 saat'], [12, '12 saat'], [24, '1 gün'], [48, '2 gün'], [72, '3 gün'], [null, 'Süresiz']] as const).map(([h, label]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setHours(h)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${hours === h ? 'border-brand bg-brand text-white' : 'border-line bg-surface hover:bg-surface-2'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted">
              {hours ? 'Herkes oy verince ya da süre dolunca oylama kendiliğinden kapanır ve ratingler açılır. Gerekirse sonradan ek süre verebilirsin.' : 'Oylama herkes oy verince ya da sen kapatınca biter.'}
            </p>
          </div>
        )}

        <p className="rounded-xl bg-surface-2 p-3 text-xs leading-relaxed text-muted">
          {finished
            ? changed
              ? 'Skor değişirse gol ve asistler yeniden onaya düşer; oyuncuların bildirimleri skorla tekrar karşılaştırılır.'
              : 'Golcü ve asistleri maç sayfasındaki "Gol ve asist onayı" bölümünden düzenleyebilirsin.'
            : 'Sadece skoru gir. Kaydedince maç bitti sayılır, kapalı oylama açılır ve maçta oynayanlar kendi gol ve asist sayısını bildirir. Bildirimleri skorla karşılaştırıp onaylayınca golcüler görünür.'}
        </p>
        <button className="btn-primary w-full py-3" onClick={save}>
          {finished ? 'Kaydet' : 'Maçı bitir ve oylamayı aç'}
        </button>
      </div>
    </div>
  )
}
