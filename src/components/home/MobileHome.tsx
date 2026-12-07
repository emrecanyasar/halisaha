import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../../store/StoreContext'
import { attendanceInfo, matchStart, nextMatch, pendingTasks, realGroups } from '../../lib/home'
import { generalRating, playerSummary, score } from '../../lib/stats'
import { fmtGeneral, fmtGeneralDelta, fmtMatch, ratingColor } from '../../lib/utils'
import { adminGroups } from '../../lib/groups'
import type { Match, Player } from '../../types'
import { Icon } from '../ui'
import { shareMissing } from './NextMatchCard'

/**
 * Üyenin telefondaki ana sayfası (tasarım U1 · S3 · P2 · F2 · İ1): yalnızca önemli şeyler.
 * Selamlama → bekleyen işler bandı → sıradaki maç (fotoğraflı geri sayım) →
 * son maç performansım (büyük rating + form) → fikstür ve sonuçlar (tek liste).
 */

const PHOTO = `${import.meta.env.BASE_URL}hero-web.jpg`

/** Dakikada bir yenilenen şimdiki zaman (geri sayım için) */
const useNow = () => {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(id)
  }, [])
  return now
}

const upper = (s: string) => s.toLocaleUpperCase('tr-TR')

export default function MobileHome({ me }: { me: Player }) {
  const { data } = useStore()
  const today = new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' })
  const first = me.name.split(' ')[0] ?? me.name
  const groups = realGroups(data)
  const next = useMemo(() => nextMatch(data), [data])
  const tasks = useMemo(() => pendingTasks(data), [data])

  return (
    <div className="flex flex-col gap-5 px-4 pb-6 pt-5">
      <div>
        <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-muted">{today}</div>
        <h1 className="mt-2 font-display text-[26px]">SELAM, {upper(first)}</h1>
      </div>

      {tasks.length > 0 && <TaskBand tasks={tasks} />}

      {groups.length === 0 ? <NoGroup /> : next ? <NextHero match={next} /> : <NoMatch />}

      <MyLastMatch player={me} />

      {groups.length > 0 && <Fixtures />}
    </div>
  )
}

/** İnce sarı bant: kaç iş var, ilki ne; dokununca ilk işe gider */
function TaskBand({ tasks }: { tasks: ReturnType<typeof pendingTasks> }) {
  const [t, ...rest] = tasks
  return (
    <Link to={t!.to} className="flex items-center gap-3 border border-amber-700 bg-amber-400/8 px-3.5 py-3 hover:bg-amber-400/12">
      <span className="grid h-[22px] w-[22px] shrink-0 place-items-center bg-amber-400 text-xs font-black text-black">{tasks.length}</span>
      <span className="min-w-0 flex-1 truncate text-[13px]">
        <b>{t!.title}</b> <span className="text-muted">· {t!.detail}</span>
        {rest.length > 0 && <span className="text-muted"> · +{rest.length} iş</span>}
      </span>
      <Icon name="arrow" size={16} className="shrink-0 text-amber-400" />
    </Link>
  )
}

/** Sıradaki maç (S3): fotoğraf üstünde büyük geri sayım, katılım düğmeleri */
function NextHero({ match }: { match: Match }) {
  const store = useStore()
  const me = store.data.currentUserId
  const now = useNow()
  const start = matchStart(match).getTime()
  const ms = start - now
  const { yes, need, missing } = attendanceInfo(match)
  const mine = me ? match.attendance?.[me] : undefined
  const min = Math.max(0, Math.ceil(ms / 60_000))
  const days = Math.floor(min / 1440)
  // 1 günden azsa SS:DD, fazlaysa gün sayısı
  const big = ms <= 0 ? 'BAŞLADI' : days >= 1 ? `${days} GÜN` : `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
  const small = ms <= 0 ? 'MAÇ OYNANIYOR' : days >= 1 ? `${Math.floor((min % 1440) / 60)} SAAT DAHA` : 'SAAT · DAKİKA KALDI'
  const when = new Date(start).toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div
      className="on-media flex min-h-[250px] flex-col justify-end bg-cover p-[18px] text-white"
      style={{ backgroundImage: `linear-gradient(180deg, rgba(0,0,0,.25) 0%, rgba(0,0,0,.55) 45%, rgba(0,0,0,.95) 100%), url(${PHOTO})`, backgroundPosition: 'center 60%' }}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-brand">Sıradaki maç · {when}</span>
        <button
          onClick={() => shareMissing(match, missing)}
          aria-label="Maçı paylaş"
          className="-mr-2 -mt-2 grid h-9 w-9 shrink-0 place-items-center text-white/70 hover:text-brand"
        >
          <Icon name="link" size={16} />
        </button>
      </div>
      <Link to={`/mac/${match.id}`} className="block">
        <div className="mt-1 font-display text-[54px] tabular-nums">{big}</div>
        <div className="text-[11px] font-bold tracking-[0.14em] text-white/60">{small}</div>
        <div className="mt-3.5 truncate text-[15px] font-extrabold">
          {match.teamA.name} – {match.teamB.name} · {match.time}
        </div>
        <div className="mt-0.5 truncate text-xs text-white/70">
          {match.venue ? `${match.venue} · ` : ''}
          {yes}/{need} geliyor
          {missing > 0 ? <span className="text-orange-400"> · {missing} eksik</span> : <span className="text-brand"> · kadro tamam</span>}
        </div>
      </Link>
      {me && (
        <div className="mt-3.5 grid grid-cols-2 gap-2">
          <button
            onClick={() => store.setAttendance(match.id, me, mine === 'yes' ? null : 'yes')}
            className={`py-3 text-[11px] font-extrabold uppercase tracking-[0.12em] ${mine === 'yes' ? 'bg-brand text-black' : 'border border-white/25 bg-black/40'}`}
          >
            {mine === 'yes' ? '✓ Geliyorum' : 'Geliyorum'}
          </button>
          <button
            onClick={() => store.setAttendance(match.id, me, mine === 'no' ? null : 'no')}
            className={`py-3 text-[11px] font-extrabold uppercase tracking-[0.12em] ${mine === 'no' ? 'on-media bg-red-600 text-white' : 'border border-white/25 bg-black/40'}`}
          >
            {mine === 'no' ? '✕ Gelmiyorum' : 'Gelmiyorum'}
          </button>
        </div>
      )}
    </div>
  )
}

function NoGroup() {
  return (
    <div className="border border-white/15 p-5">
      <div className="font-display text-2xl">HENÜZ BİR GRUPTA DEĞİLSİN</div>
      <p className="mt-3 text-sm text-muted">Kendi grubunu kur ya da arkadaşının davet koduyla katıl.</p>
      <Link to="/gruplarim" className="btn-hero mt-4 bg-brand text-black">Grup kur / katıl</Link>
    </div>
  )
}

function NoMatch() {
  const { data } = useStore()
  const canCreate = adminGroups(data).some((g) => !g.demo)
  return (
    <div className="border border-white/15 p-5">
      <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-muted">Sıradaki maç</div>
      <div className="mt-2 font-display text-2xl">PLANLANMIŞ MAÇIN YOK</div>
      <p className="mt-2 text-xs text-muted">{canCreate ? 'Gün ve saati belirleyip üyeleri çağır.' : 'Yönetici maç oluşturunca burada görünecek.'}</p>
      {canCreate && <Link to="/mac/yeni" className="btn-hero mt-4 bg-brand text-black">+ Maç oluştur</Link>}
    </div>
  )
}

/** Son maç performansım (P2): büyük maç puanı, değişim, gol/asist, genel güç, son 5 maç çubukları */
function MyLastMatch({ player }: { player: Player }) {
  const { data } = useStore()
  const info = useMemo(() => {
    const rated = playerSummary(data, player).form.filter((f) => f.rating != null)
    const last = rated.at(-1)
    if (!last) return null
    const prev = rated.at(-2)
    const steps = generalRating(data, player.id).steps
    const step = steps.at(-1)
    const m = last.match
    const goalsOk = !m.goalsPending
    return {
      m,
      rating: last.rating!,
      delta: prev ? last.rating! - prev.rating! : null,
      result: last.result,
      goals: goalsOk ? m.goals.filter((g) => g.scorerId === player.id).length : null,
      assists: goalsOk ? m.goals.filter((g) => g.assistId === player.id).length : null,
      general: step ? step.after : null,
      generalDelta: step ? step.after - step.before : null,
      bars: rated.slice(-5).map((f) => f.rating!),
    }
  }, [data, player])
  if (!info) return null
  const { m } = info
  const s = score(m)
  const color = ratingColor(info.rating)
  const resultText = info.result === 'G' ? 'Kazandın' : info.result === 'B' ? 'Berabere' : 'Kaybettin'
  const day = new Date(`${m.date}T00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })

  return (
    <Link to={`/mac/${m.id}`} className="block border border-line bg-surface p-4 hover:bg-white/3">
      <div className="flex justify-between gap-3 text-[10px] font-extrabold uppercase tracking-[0.16em] text-muted">
        <span>Son maç performansın</span>
        <span className="truncate">
          {day} · {m.teamA.name} {s.a}–{s.b} {m.teamB.name}
        </span>
      </div>
      <div className="mt-3.5 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2.5">
            <span className="font-display text-[64px] tabular-nums" style={{ color }}>{fmtMatch(info.rating)}</span>
            {info.delta != null && Math.abs(info.delta) >= 0.005 && (
              <span className={`text-xs font-bold ${info.delta > 0 ? 'text-brand' : 'text-red-400'}`}>
                {info.delta > 0 ? '▲' : '▼'} {Math.abs(info.delta).toFixed(2)}
              </span>
            )}
          </div>
          <div className="mt-1.5 text-xs text-muted">
            {resultText}
            {info.goals != null && ` · ${info.goals} gol · ${info.assists} asist`}
            {info.general != null && (
              <>
                {' · '}
                <span className="text-ink">
                  Genel {fmtGeneral(info.general)}
                  {info.generalDelta != null && ` (${fmtGeneralDelta(info.generalDelta)})`}
                </span>
              </>
            )}
          </div>
        </div>
        {/* Son 5 maç puanı; en sağdaki bu maç */}
        <div className="flex h-16 shrink-0 items-end gap-[5px]" aria-label="Son maç puanları">
          {info.bars.map((r, i) => (
            <span
              key={i}
              className="w-3"
              title={fmtMatch(r)}
              style={{ height: `${Math.max(8, Math.min(100, (r / 10) * 100))}%`, background: i === info.bars.length - 1 ? color : '#3f3f46' }}
            />
          ))}
        </div>
      </div>
    </Link>
  )
}

/** Fikstür ve sonuçlar (F2): gruplarımın yaklaşan ve biten maçları tek listede */
function Fixtures() {
  const { data } = useStore()
  const [all, setAll] = useState(false)
  const rows = useMemo(() => {
    const ids = new Set(realGroups(data).map((g) => g.id))
    const mine = data.matches.filter((m) => ids.has(m.groupId))
    const key = (m: Match) => m.date + m.time
    const up = mine.filter((m) => m.status === 'planned').sort((a, b) => (key(a) < key(b) ? -1 : 1))
    const done = mine.filter((m) => m.status === 'finished').sort((a, b) => (key(a) < key(b) ? 1 : -1))
    return { up, done }
  }, [data])
  const up = all ? rows.up : rows.up.slice(0, 2)
  const done = all ? rows.done : rows.done.slice(0, 3)
  const more = rows.up.length + rows.done.length > up.length + done.length
  if (!up.length && !done.length) return null

  return (
    <section className="mt-1">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-[22px]">
          <span className="text-brand">FİKSTÜR</span> ve SONUÇLAR
        </h2>
        {(more || all) && (
          <button onClick={() => setAll(!all)} className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-ink">
            {all ? 'Daha az' : 'Tümü →'}
          </button>
        )}
      </div>
      <div className="mt-3">
        {[...up, ...done].map((m) => (
          <FixtureRow key={m.id} m={m} />
        ))}
      </div>
    </section>
  )
}

const dayLabel = (m: Match) => {
  const d = new Date(`${m.date}T00:00`)
  const t = new Date()
  t.setHours(0, 0, 0, 0)
  const diff = Math.round((d.getTime() - t.getTime()) / 864e5)
  if (diff === 0) return 'BUGÜN'
  if (diff === 1) return 'YARIN'
  if (diff === -1) return 'DÜN'
  if (diff > 1 && diff < 7) return `${upper(d.toLocaleDateString('tr-TR', { weekday: 'short' }).replace('.', ''))} ${d.getDate()}`
  return `${d.getDate()} ${upper(d.toLocaleDateString('tr-TR', { month: 'short' }).replace('.', ''))}`
}

function FixtureRow({ m }: { m: Match }) {
  const done = m.status === 'finished'
  const s = score(m)
  return (
    <Link to={`/mac/${m.id}`} className="grid grid-cols-[58px_minmax(0,1fr)_56px] items-center gap-2.5 border-b border-white/8 py-3 hover:bg-white/3">
      <span className="text-[11px] font-extrabold tracking-[0.06em] text-muted">{dayLabel(m)}</span>
      <span className="min-w-0">
        <TeamLine name={m.teamA.name} color={m.teamA.color} />
        <TeamLine name={m.teamB.name} color={m.teamB.color} className="mt-1" />
      </span>
      {done ? (
        <span className="text-right font-display text-lg tabular-nums">
          {s.a}–{s.b}
        </span>
      ) : (
        <span className="text-right text-xs font-extrabold text-brand">{m.time}</span>
      )}
    </Link>
  )
}

const TeamLine = ({ name, color, className = '' }: { name: string; color: string; className?: string }) => (
  <span className={`flex items-center gap-2 text-[13px] font-bold ${className}`}>
    <span className="h-2.5 w-2.5 shrink-0 border border-white/30" style={{ background: color }} />
    <span className="truncate">{name}</span>
  </span>
)
