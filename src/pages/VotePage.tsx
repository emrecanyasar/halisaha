import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { usePlayerMap, useStore } from '../store/StoreContext'
import { Avatar, EmptyState, Icon, PageHeader } from '../components/ui'
import { ATTR_WEIGHTS, attrKeysFor, attrLabels, keyAttrs, positionText } from '../lib/constants'
import { isRevealed, participants, sideOf } from '../lib/stats'
import { voteScore } from '../lib/rating'
import { GoalClaimCard } from '../components/GoalReport'
import { ratingColor } from '../lib/utils'
import type { Attributes } from '../types'
import { BONUS } from '../lib/bonus'

const DEFAULT: Attributes = { hucum: 6, teknik: 6, pas: 6, savunma: 6, fizik: 6, hiz: 6 }

/** Maç sonu kapalı oylama: tek tek oyuncu, her oyuncuya 5 özellik puanı. Maç puanı = ortalama. */
export default function VotePage() {
  const { id } = useParams()
  const store = useStore()
  const { data } = store
  const players = usePlayerMap()
  const nav = useNavigate()
  const match = data.matches.find((m) => m.id === id)
  const me = data.currentUserId

  const targets = useMemo(() => {
    if (!match || !me) return []
    const mySide = sideOf(match, me)
    // Önce kendi takım arkadaşları, sonra rakipler
    return participants(match)
      .filter((p) => p !== me)
      .sort((a, b) => Number(sideOf(match, a) !== mySide) - Number(sideOf(match, b) !== mySide))
  }, [match, me])

  const [vals, setVals] = useState<Record<string, Attributes>>(() => {
    const init: Record<string, Attributes> = {}
    for (const t of targets) init[t] = data.votes.find((v) => v.matchId === id && v.voterId === me && v.targetId === t)?.attrs ?? { ...DEFAULT }
    return init
  })
  const [done, setDone] = useState<Set<string>>(() => new Set(targets.filter((t) => data.votes.some((v) => v.matchId === id && v.voterId === me && v.targetId === t))))
  const [idx, setIdx] = useState(0)
  // Maçın oyuncusu seçimi (kendisi hariç)
  const [mvp, setMvp] = useState<string | null>(() => data.mvpVotes.find((v) => v.matchId === id && v.voterId === me)?.playerId ?? null)
  // 1. adım: oyuncuları puanla · 2. adım: maçın oyuncusunu seç
  const [step, setStep] = useState<'rate' | 'mvp'>('rate')

  if (!match) return <EmptyState title="Maç bulunamadı" />
  if (!me)
    return (
      <div className="p-4">
        <PageHeader title="Oy ver" />
        <EmptyState title="Önce giriş yap" action={<Link to="/giris" className="btn-primary">Giriş yap</Link>} />
      </div>
    )
  if (!participants(match).includes(me))
    return (
      <div className="p-4">
        <PageHeader title="Oy ver" />
        <EmptyState title="Bu maçta oynamadın" text="Sadece maçta oynayanlar birbirine oy verebilir." />
      </div>
    )
  if (match.status !== 'finished' || isRevealed(match, data.votes))
    return (
      <div className="p-4">
        <PageHeader title="Oy ver" />
        <EmptyState title="Oylama açık değil" text={match.status !== 'finished' ? 'Maç bitince oylama açılır.' : 'Bu maçın oylaması kapandı.'} />
      </div>
    )
  if (!targets.length)
    return (
      <div className="p-4">
        <PageHeader title="Oy ver" />
        <EmptyState title="Puanlanacak oyuncu yok" />
      </div>
    )

  const mySide = sideOf(match, me)
  const i = Math.min(idx, targets.length - 1)
  const cur = targets[i]!
  const p = players.get(cur)
  const v = vals[cur] ?? DEFAULT
  const teammate = sideOf(match, cur) === mySide
  const team = sideOf(match, cur) === 'A' ? match.teamA : match.teamB
  const score = voteScore(v, p?.position)
  const labels = attrLabels(p?.position)
  const important = p ? keyAttrs(p.position) : []
  // Mevki için önemli özellikler önce
  // FIFA kartı sırası (önemli olanlar vurgulu)
  const order = attrKeysFor(p?.position)
  const left = targets.length - done.size
  const editing = data.votes.some((x) => x.matchId === match.id && x.voterId === me)
  const last = i === targets.length - 1

  const setAttr = (k: keyof Attributes, n: number) => {
    setVals((x) => ({ ...x, [cur]: { ...v, [k]: n } }))
    setDone((s) => new Set(s).add(cur))
  }
  const goStep = (st: 'rate' | 'mvp') => {
    setStep(st)
    window.scrollTo({ top: 0 })
  }
  const next = () => {
    setDone((s) => new Set(s).add(cur))
    if (!last) setIdx(i + 1)
    else if (targets.every((t) => t === cur || done.has(t))) goStep('mvp')
  }
  const submit = () => {
    store.submitVotes(match.id, me, targets.map((t) => ({ targetId: t, attrs: vals[t] ?? DEFAULT })), mvp)
    nav(`/mac/${match.id}`, { replace: true })
  }

  return (
    <div className="lg:max-w-2xl">
      <PageHeader title="Kapalı oylama" />
      <div className="space-y-3 px-4 lg:px-0">
        <div className="flex items-start gap-3 rounded-2xl bg-surface-2 p-3 text-xs text-muted">
          <Icon name="lock" size={18} className="mt-0.5 shrink-0 text-brand" />
          <p>Oyların gizli; kimse kime kaç verdiğini göremez. Her oyuncunun özelliklerini 1–10 arası puanla. Maç puanı mevkiye göre hesaplanır: forvette şut ve hız, defansta ikili mücadele daha çok sayılır. Kalecilerin özellikleri farklıdır.</p>
        </div>

        {editing && (
          <div className="flex items-start gap-3 rounded-2xl border border-brand/30 bg-brand-soft p-3 text-xs text-ink">
            <Icon name="edit" size={18} className="mt-0.5 shrink-0 text-brand" />
            <p><b>Oylarını düzenliyorsun.</b> Daha önce verdiğin puanlar ve maçın oyuncusu seçimin yüklendi. Oylama kapanana kadar istediğin kadar değiştirip yeniden gönderebilirsin.</p>
          </div>
        )}

        <GoalClaimCard match={match} />

        <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1 text-xs font-semibold">
          <button type="button" onClick={() => goStep('rate')} className={`rounded-lg py-2 ${step === 'rate' ? 'bg-surface text-ink shadow-sm' : 'text-muted'}`}>
            1 · Oyuncuları puanla {left === 0 && '✓'}
          </button>
          <button type="button" onClick={() => left === 0 && goStep('mvp')} disabled={left > 0} className={`rounded-lg py-2 disabled:opacity-50 ${step === 'mvp' ? 'bg-surface text-ink shadow-sm' : 'text-muted'}`}>
            2 · Maçın oyuncusu {mvp && '✓'}
          </button>
        </div>

        {step === 'rate' && (<>
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs text-muted">
            <span className="font-bold text-ink">{i + 1} / {targets.length} oyuncu</span>
            <span>{done.size} tamamlandı</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${(done.size / targets.length) * 100}%` }} />
          </div>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1 pt-1">
          {targets.map((t, ti) => {
            const tp = players.get(t)
            const tTeam = sideOf(match, t) === 'A' ? match.teamA : match.teamB
            const on = ti === i
            return (
              <button
                key={t}
                type="button"
                onClick={() => setIdx(ti)}
                aria-label={tp?.name}
                className={`relative shrink-0 rounded-full transition ${on ? 'ring-2 ring-brand ring-offset-2' : done.has(t) ? '' : 'opacity-50'}`}
              >
                <Avatar player={tp} size={40} color={tTeam.color} />
                {done.has(t) && (
                  <span className="absolute -bottom-0.5 -right-0.5 grid h-4 w-4 place-items-center rounded-full border-2 border-surface bg-brand text-white">
                    <Icon name="check" size={9} />
                  </span>
                )}
              </button>
            )
          })}
        </div>

        <div className="card space-y-4 p-4">
          <div className="flex items-center gap-3">
            <Avatar player={p} size={52} color={team.color} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-lg font-extrabold">{p?.name}</div>
              <div className="truncate text-xs text-muted">
                {p && positionText(p)} · {teammate ? 'Takım arkadaşın' : 'Rakip'}
              </div>
            </div>
            <div className="flex flex-col items-center gap-0.5">
              <span className="grid h-11 min-w-14 place-items-center rounded-xl px-2 text-xl font-extrabold text-white" style={{ background: ratingColor(score) }}>
                {score.toFixed(1)}
              </span>
              <span className="text-[10px] text-muted">maç puanı</span>
            </div>
          </div>

          {order.map((k) => {
            const key = important.includes(k)
            const w = p ? Math.round(ATTR_WEIGHTS[p.position][k] * 100) : null
            return (
              <label key={k} className={`block rounded-xl ${key ? 'border-2 border-green-300 bg-green-50 px-3 py-2.5' : 'px-1'}`}>
                <span className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="min-w-0">
                    <span className="mr-1.5 inline-flex items-center gap-1.5">
                      {key && <span className="text-green-700" aria-hidden>★</span>}
                      <b className={key ? 'text-base text-green-900' : ''}>{labels[k].long}</b>
                    </span>
                    {key && <span className="mr-1.5 rounded-full bg-green-600 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">Önemli</span>}
                    <span className={`text-[11px] ${key ? 'text-green-800' : 'text-muted'}`}>
                      {w === null ? labels[k].hint : w > 0 ? `${labels[k].hint} · puana etkisi %${w}` : `${labels[k].hint} · bu mevkide puana etkisi yok`}
                    </span>
                  </span>
                  <b className={`tabular-nums ${key ? 'text-lg' : ''}`} style={{ color: ratingColor(v[k]) }}>{v[k]}</b>
                </span>
                <input
                  type="range"
                  min={1}
                  max={10}
                  step={1}
                  value={v[k]}
                  onChange={(e) => setAttr(k, Number(e.target.value))}
                  className="mt-1 h-6 w-full cursor-pointer"
                  style={{ accentColor: key ? '#15803d' : '#16a34a' }}
                  aria-label={`${p?.name} ${labels[k].long}`}
                />
              </label>
            )
          })}

          <div className="flex gap-2">
            <button type="button" className="btn-ghost flex-1 py-3" onClick={() => setIdx(Math.max(0, i - 1))} disabled={i === 0}>
              ← Önceki
            </button>
            <button type="button" className="btn-primary flex-[2] py-3" onClick={next}>
              {last ? 'Tamam ✓' : 'Sonraki oyuncu →'}
            </button>
          </div>
        </div>
        </>)}

        {step === 'mvp' && (
        <div className="card space-y-3 p-4">
          <div>
            <div className="flex items-center gap-2 font-bold">
              <Icon name="star" size={18} className="text-amber-500" filled /> Maçın oyuncusu kim?
            </div>
            <p className="text-xs text-muted">Bir oyuncu seç (kendin hariç). En çok oyu alan maçın oyuncusu olur ve maç puanına +{BONUS.mvp.toFixed(1).replace('.', ',')} bonus alır. Seçimin gizli kalır.</p>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {targets.map((t) => {
              const tp = players.get(t)
              const tTeam = sideOf(match, t) === 'A' ? match.teamA : match.teamB
              const on = mvp === t
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setMvp(t)}
                  aria-pressed={on}
                  className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-xs transition ${on ? 'border-amber-400 bg-amber-50 font-bold' : 'border-line hover:bg-surface-2'}`}
                >
                  <span className="relative">
                    <Avatar player={tp} size={40} color={tTeam.color} />
                    {on && (
                      <span className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-amber-400 text-white">
                        <Icon name="star" size={11} filled />
                      </span>
                    )}
                  </span>
                  <span className="w-full truncate text-center">{tp?.name ?? 'Oyuncu'}</span>
                </button>
              )
            })}
          </div>
          <button type="button" className="btn-ghost w-full py-2.5" onClick={() => goStep('rate')}>
            ← Puanlara dön
          </button>
        </div>
        )}

        <div className="sticky bottom-20 pt-1 lg:bottom-4">
          {step === 'rate' ? (
            <button className="btn-primary w-full py-3 shadow-xl" onClick={() => goStep('mvp')} disabled={left > 0}>
              {left > 0 ? `${left} oyuncu daha puanla` : 'Devam: maçın oyuncusunu seç →'}
            </button>
          ) : (
            <button className="btn-primary w-full py-3 shadow-xl" onClick={submit} disabled={left > 0 || !mvp}>
              {!mvp ? 'Maçın oyuncusunu seç' : editing ? 'Değişiklikleri kaydet' : 'Oylarımı gönder'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
