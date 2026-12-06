import { useEffect, useState } from 'react'
import { usePlayerMap, useStore } from '../store/StoreContext'
import { Avatar, Icon } from './ui'
import { checkTeams, initialValues, type Tally } from '../lib/goals'
import type { Match, TeamSide } from '../types'

function Stepper({ value, onChange, label, max = 30 }: { value: number; onChange: (v: number) => void; label: string; max?: number }) {
  return (
    <span className="inline-flex items-center overflow-hidden rounded-xl border border-line">
      <button type="button" className="grid h-9 w-9 place-items-center bg-surface-2 text-lg disabled:opacity-40" onClick={() => onChange(value - 1)} disabled={value <= 0} aria-label={`${label} azalt`}>−</button>
      <span className="w-8 text-center font-extrabold tabular-nums">{value}</span>
      <button type="button" className="grid h-9 w-9 place-items-center bg-surface-2 text-lg disabled:opacity-40" onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={`${label} artır`}>+</button>
    </span>
  )
}

/** Maçta oynayan oyuncu kendi gol / asist sayısını bildirir (yönetici onaylayana kadar değiştirebilir) */
export function GoalClaimCard({ match }: { match: Match }) {
  const store = useStore()
  const { data } = store
  const me = data.currentUserId
  const mine = data.goalClaims.find((c) => c.matchId === match.id && c.playerId === me)
  const [v, setV] = useState<Tally>({ goals: mine?.goals ?? 0, assists: mine?.assists ?? 0 })
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    if (mine) setV({ goals: mine.goals, assists: mine.assists })
  }, [mine?.goals, mine?.assists]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!me || match.status !== 'finished' || !match.goalsPending) return null
  const inMatch = [...match.teamA.slots, ...match.teamB.slots].includes(me)
  if (!inMatch) return null
  const dirty = !mine || mine.goals !== v.goals || mine.assists !== v.assists

  return (
    <div className="card space-y-3 p-4">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand/10 text-lg">⚽</span>
        <div className="min-w-0 flex-1">
          <div className="font-bold">Bu maçta kaç gol ve asistin var?</div>
          <p className="text-xs text-muted">Sadece sen ve grup yöneticileri görür. Yönetici skorla karşılaştırıp onaylayınca maçta görünür.</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <label className="flex items-center gap-3 text-sm font-semibold">
          Gol <Stepper label="Gol" value={v.goals} onChange={(n) => (setV((x) => ({ ...x, goals: n })), setSaved(false))} />
        </label>
        <label className="flex items-center gap-3 text-sm font-semibold">
          Asist <Stepper label="Asist" value={v.assists} onChange={(n) => (setV((x) => ({ ...x, assists: n })), setSaved(false))} />
        </label>
        <button
          className="btn-primary ml-auto py-2"
          disabled={!dirty}
          onClick={() => {
            store.setGoalClaim(match.id, v.goals, v.assists)
            setSaved(true)
          }}
        >
          {mine && !dirty ? (
            <>
              <Icon name="check" size={16} /> {saved ? 'Kaydedildi' : 'Bildirildi'}
            </>
          ) : mine ? (
            'Güncelle'
          ) : (
            'Bildir'
          )}
        </button>
      </div>
    </div>
  )
}

/** Yönetici: oyuncu bildirimlerini skorla karşılaştırır, gerekirse düzeltir ve onaylar */
export function GoalApproval({ match, open: openProp, onOpenChange }: { match: Match; open?: boolean; onOpenChange?: (open: boolean) => void }) {
  const store = useStore()
  const { data } = store
  const players = usePlayerMap()
  const [openState, setOpenState] = useState(!!match.goalsPending)
  // open verilirse açılıp kapanmayı çağıran yönetir (düğme sahanın altında)
  const controlled = openProp !== undefined
  const open = controlled ? openProp : openState
  const setOpen = (o: boolean) => (controlled ? onOpenChange?.(o) : setOpenState(o))
  const [values, setValues] = useState<Record<string, Tally>>(() => initialValues(match, data.goalClaims))
  // Yeni bildirim geldikçe (dokunulmamış satırlar için) güncelle
  const [touched, setTouched] = useState<Set<string>>(new Set())
  useEffect(() => {
    const fresh = initialValues(match, data.goalClaims)
    setValues((cur) => Object.fromEntries(Object.keys(fresh).map((id) => [id, touched.has(id) ? (cur[id] ?? fresh[id]!) : fresh[id]!])))
  }, [data.goalClaims, match]) // eslint-disable-line react-hooks/exhaustive-deps

  if (match.status !== 'finished') return null
  const checks = checkTeams(match, values)
  const blocked = checks.some((c) => c.tooManyGoals || c.tooManyAssists)
  const claimed = (id: string) => data.goalClaims.some((c) => c.matchId === match.id && c.playerId === id)
  const set = (id: string, k: keyof Tally, n: number) => {
    setTouched((s) => new Set(s).add(id))
    setValues((x) => ({ ...x, [id]: { ...(x[id] ?? { goals: 0, assists: 0 }), [k]: Math.max(0, n) } }))
  }

  if (!open)
    return controlled ? null : (
      <button className="btn-ghost w-full" onClick={() => setOpen(true)}>
        <Icon name="edit" size={16} /> Gol ve asistleri düzenle
      </button>
    )

  const teamBlock = (side: TeamSide) => {
    const team = side === 'A' ? match.teamA : match.teamB
    const c = checks.find((x) => x.side === side)!
    const ids = team.slots.filter((s): s is string => !!s)
    const reported = ids.filter(claimed).length
    const status = c.tooManyGoals
      ? { cls: 'bg-red-500/15 text-red-400', text: `${c.goals - c.score} gol fazla` }
      : c.tooManyAssists
        ? { cls: 'bg-red-500/15 text-red-400', text: 'Asist golden fazla' }
        : c.unassigned > 0
          ? { cls: 'bg-amber-500/15 text-amber-500', text: `${c.unassigned} gol sahipsiz` }
          : { cls: 'bg-brand-soft text-brand', text: 'Skorla eşleşiyor' }
    return (
      <div key={side} className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="h-3 w-3 rounded-sm" style={{ background: team.color }} />
          <b className="text-sm">{team.name}</b>
          <span className="text-xs text-muted">
            Skor {c.score} · bildirilen {c.goals} gol, {c.assists} asist · {reported}/{ids.length} kişi bildirdi
          </span>
          <span className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-bold ${status.cls}`}>{status.text}</span>
        </div>
        <div className="divide-y divide-line rounded-xl border border-line">
          {ids.map((id) => {
            const p = players.get(id)
            const v = values[id] ?? { goals: 0, assists: 0 }
            return (
              <div key={id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2">
                <Avatar player={p} size={30} color={team.color} />
                <div className="min-w-[110px] flex-1">
                  <div className="truncate text-sm font-semibold">{p?.name}</div>
                  <div className={`text-[11px] ${claimed(id) ? 'text-brand' : 'text-muted'}`}>{claimed(id) ? 'Bildirdi' : 'Bildirmedi'}</div>
                </div>
                <span className="flex items-center gap-1.5 text-xs text-muted">
                  Gol <Stepper label={`${p?.name} gol`} value={v.goals} onChange={(n) => set(id, 'goals', n)} />
                </span>
                <span className="flex items-center gap-1.5 text-xs text-muted">
                  Asist <Stepper label={`${p?.name} asist`} value={v.assists} onChange={(n) => set(id, 'assists', n)} />
                </span>
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  return (
    <div className="card space-y-4 p-4">
      <div>
        <h2 className="font-bold">Gol ve asist onayı</h2>
        <p className="text-xs text-muted">
          Oyuncuların bildirdiği sayılar skorla karşılaştırılıyor. Gerekirse düzelt ve onayla. Sahipsiz kalan goller "kendi kalesine / bilinmiyor" olarak kalır.
        </p>
      </div>
      {teamBlock('A')}
      {teamBlock('B')}
      {blocked && <p className="text-sm font-medium text-red-500">Bildirilen goller skoru, asistler golleri geçemez. Sayıları düzelt ya da skoru değiştir.</p>}
      <div className="flex gap-2">
        {!match.goalsPending && (
          <button className="btn-ghost flex-1" onClick={() => setOpen(false)}>
            Vazgeç
          </button>
        )}
        <button
          className="btn-primary flex-[2]"
          disabled={blocked}
          onClick={() => {
            store.approveGoals(match.id, values)
            setOpen(false)
          }}
        >
          <Icon name="check" size={16} /> Onayla ve göster
        </button>
      </div>
    </div>
  )
}
