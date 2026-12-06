import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../../store/StoreContext'
import MatchRow from '../MatchRow'
import { formatDayHeader } from '../../lib/utils'
import { adminGroups, isMember, visibleGroups } from '../../lib/groups'
import { attendanceInfo } from '../../lib/home'
import { isRevealed, matchVotes, participants, score, votingProgress } from '../../lib/stats'
import type { Match, Vote } from '../../types'

type Tab = 'all' | 'upcoming' | 'finished'

const ALL = '__all__'
const MINE = '__mine__'

/** Maç listesi: grup filtresi, sekmeler.
 *  landing: tanıtım sayfasındaki görünüm (kare çipler, sağda YAKLAŞAN/BİTEN, gün gün tek panel)
 *  aksi halde üye paneli: fikstür tablosu (tasarım 8F) */
export default function MatchFeed({ landing = false }: { landing?: boolean }) {
  const { data } = useStore()
  const me = data.currentUserId
  const [tab, setTab] = useState<Tab>(landing ? 'upcoming' : 'all')
  // Üye kendi gruplarıyla başlar
  const [filter, setFilter] = useState<string>(() => (!landing && visibleGroups(data).some((g) => isMember(g, me)) ? MINE : ALL))

  const { upcoming, finished, chips, groupName } = useMemo(() => {
    const groups = visibleGroups(data)
    const byId = new Map(groups.map((g) => [g.id, g]))
    const mine = groups.filter((g) => isMember(g, me))
    const chips = [
      ...(mine.length ? [{ id: MINE, name: 'Gruplarım' }] : []),
      { id: ALL, name: 'Tüm gruplar' },
      ...[...groups].sort((a, b) => Number(isMember(b, me)) - Number(isMember(a, me)) || a.name.localeCompare(b.name, 'tr')).map((g) => ({ id: g.id, name: g.name })),
    ]
    const show = (m: Match) =>
      byId.has(m.groupId) && (filter === ALL || (filter === MINE ? mine.some((g) => g.id === m.groupId) : m.groupId === filter))
    const visible = data.matches.filter(show)
    const key = (m: Match) => m.date + m.time
    const upcoming = visible.filter((m) => m.status === 'planned').sort((a, b) => (key(a) < key(b) ? -1 : 1))
    const finished = visible.filter((m) => m.status === 'finished').sort((a, b) => (key(a) < key(b) ? 1 : -1))
    return { upcoming, finished, chips, groupName: (id: string) => byId.get(id)?.name }
  }, [data, filter, me])

  // "Tümü": önce yaklaşanlar (yakından uzağa), sonra bitenler (yeniden eskiye)
  const days = useMemo(() => {
    const list = tab === 'upcoming' ? upcoming : tab === 'finished' ? finished : [...upcoming, ...finished]
    const g = new Map<string, Match[]>()
    for (const m of list) g.set(m.date, [...(g.get(m.date) ?? []), m])
    return [...g.entries()]
  }, [tab, upcoming, finished])

  const chipBar = (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      {chips.map((c) => (
        <button
          key={c.id}
          onClick={() => setFilter(c.id)}
          className={`shrink-0 border px-3.5 py-2 text-xs transition ${
            filter === c.id ? 'border-brand bg-brand font-bold text-black' : 'border-white/20 font-semibold text-white/70 hover:border-white/40 hover:text-white'
          }`}
        >
          {c.name}
        </button>
      ))}
    </div>
  )

  if (landing)
    return <LandingFeed {...{ tab, setTab, upcoming, finished, days, groupName, chipBar }} votes={data.votes} me={me} />

  return (
    <Fixture
      {...{ tab, setTab, upcoming, finished, days, groupName, chipBar }}
      votes={data.votes}
      me={me}
      canCreate={adminGroups(data).some((g) => !g.demo)}
    />
  )
}

type FeedProps = {
  tab: Tab
  setTab: (t: Tab) => void
  upcoming: Match[]
  finished: Match[]
  days: [string, Match[]][]
  groupName: (id: string) => string | undefined
  chipBar: ReactNode
  votes: Vote[]
  me: string | null
}

const TabButton = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) => (
  <button onClick={onClick} className={on ? 'text-brand' : 'text-white/50 hover:text-white'}>
    {children}
  </button>
)

/** Tanıtım sayfası (tasarım M4 + F1): kare grup çipleri, sağda sayılı YAKLAŞAN / BİTEN, gün başlıklı tek panel */
function LandingFeed({ tab, setTab, upcoming, finished, days, groupName, chipBar, votes, me }: FeedProps) {
  return (
    <div>
      <div className="flex flex-col gap-4 border-b border-white/10 pb-4 lg:flex-row lg:items-center lg:justify-between">
        {chipBar}
        <div className="flex shrink-0 gap-5 text-xs font-extrabold uppercase tracking-[0.12em]">
          <TabButton on={tab === 'upcoming'} onClick={() => setTab('upcoming')}>Yaklaşan {upcoming.length}</TabButton>
          <TabButton on={tab === 'finished'} onClick={() => setTab('finished')}>Biten {finished.length}</TabButton>
        </div>
      </div>

      <div className="mx-auto mt-6 max-w-3xl border border-line bg-surface">
        {days.length === 0 && <p className="px-5 py-10 text-center text-sm text-white/55">{tab === 'upcoming' ? 'Şu an planlanmış açık maç yok.' : 'Henüz biten maç yok.'}</p>}
        {days.map(([date, ms]) => (
          <section key={date}>
            <div className="border-b border-line bg-surface-2 px-4 py-2 text-[11px] font-bold capitalize text-white/60">{formatDayHeader(date)}</div>
            <div className="divide-y divide-line border-b border-line">
              {ms.map((m) => (
                <MatchRow key={m.id} match={m} votes={votes} currentUserId={me} group={groupName(m.groupId)} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}

/** Üye paneli (tasarım 8F): SAAT · MAÇ · DURUM tablosu; takımlar karşılıklı, skor ya da VS ortada */
function Fixture({ tab, setTab, upcoming, finished, days, groupName, chipBar, votes, me, canCreate }: FeedProps & { canCreate: boolean }) {
  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <h2 className="font-display text-[clamp(30px,6vw,40px)]">
          <span className="text-brand">FİKSTÜR</span> ve SONUÇLAR
        </h2>
        <div className="flex gap-5 text-[11px] font-extrabold uppercase tracking-[0.12em]">
          <TabButton on={tab === 'all'} onClick={() => setTab('all')}>Tümü</TabButton>
          <TabButton on={tab === 'upcoming'} onClick={() => setTab('upcoming')}>Yaklaşan {upcoming.length}</TabButton>
          <TabButton on={tab === 'finished'} onClick={() => setTab('finished')}>Biten {finished.length}</TabButton>
        </div>
      </div>
      <div className="mt-4">{chipBar}</div>

      <FixtureTable
        className="mt-4"
        days={days}
        votes={votes}
        me={me}
        groupName={groupName}
        empty={
          <>
            {tab === 'finished' ? 'Henüz biten maç yok.' : 'Planlanmış maç yok.'}
            {canCreate && tab !== 'finished' && (
              <div className="mt-4">
                <Link to="/mac/yeni" className="btn-hero bg-brand text-black hover:brightness-110">+ Maç oluştur</Link>
              </div>
            )}
          </>
        }
      />
    </section>
  )
}

/** Gün başlıklı SAAT · MAÇ · DURUM tablosu (tasarım 8F); ana sayfada ve grup sayfasında ortak */
export function FixtureTable({ days, votes, me, groupName, empty, className = '' }: { days: [string, Match[]][]; votes: Vote[]; me: string | null; groupName?: (id: string) => string | undefined; empty: ReactNode; className?: string }) {
  return (
    <div className={`border border-line bg-surface ${className}`}>
      <div className="hidden grid-cols-[64px_1fr_120px] border-b border-line px-4 py-2 text-[10px] font-extrabold tracking-[0.16em] text-muted sm:grid">
        <span>SAAT</span>
        <span className="text-center">MAÇ</span>
        <span className="text-right">DURUM</span>
      </div>
      {days.length === 0 && <div className="px-5 py-10 text-center text-sm text-muted">{empty}</div>}
      {days.map(([date, ms]) => (
        <section key={date}>
          <div className="border-b border-line bg-surface-2 px-4 py-2 text-[11px] font-bold capitalize text-white/60">{formatDayHeader(date)}</div>
          {ms.map((m) => (
            <FixtureRow key={m.id} match={m} votes={votes} me={me} group={groupName?.(m.groupId)} />
          ))}
        </section>
      ))}
    </div>
  )
}

/** Maçları güne göre gruplar (sırayı korur) */
export const groupByDay = (list: Match[]): [string, Match[]][] => {
  const g = new Map<string, Match[]>()
  for (const m of list) g.set(m.date, [...(g.get(m.date) ?? []), m])
  return [...g.entries()]
}

function FixtureRow({ match: m, votes, me, group }: { match: Match; votes: Vote[]; me: string | null; group?: string }) {
  const finished = m.status === 'finished'
  const s = score(m)
  const aWin = finished && s.a > s.b
  const bWin = finished && s.b > s.a

  return (
    <Link
      to={`/mac/${m.id}`}
      className="grid grid-cols-[48px_1fr] items-center gap-y-1.5 border-b border-line px-4 py-3 transition hover:bg-white/3 sm:grid-cols-[64px_1fr_120px]"
    >
      <span className={`text-xs ${finished ? 'text-muted' : 'font-bold'}`}>{finished ? 'MS' : m.time}</span>
      <div className="min-w-0">
        <div className="grid grid-cols-[1fr_56px_1fr] items-center gap-2.5 sm:grid-cols-[1fr_64px_1fr]">
          <span className={`flex min-w-0 items-center justify-end gap-2 text-[13px] ${finished && !aWin && s.a !== s.b ? 'text-muted' : 'font-semibold'}`}>
            <span className="truncate">{m.teamA.name}</span>
            <span className="h-3 w-3 shrink-0 border border-black/20" style={{ background: m.teamA.color }} />
          </span>
          {finished ? (
            <span className="bg-surface-2 py-1.5 text-center font-display text-xl tabular-nums">
              {s.a}–{s.b}
            </span>
          ) : (
            <span className="border border-line py-1 text-center text-[11px] font-extrabold text-muted">VS</span>
          )}
          <span className={`flex min-w-0 items-center gap-2 text-[13px] ${finished && !bWin && s.a !== s.b ? 'text-muted' : 'font-semibold'}`}>
            <span className="h-3 w-3 shrink-0 border border-black/20" style={{ background: m.teamB.color }} />
            <span className="truncate">{m.teamB.name}</span>
          </span>
        </div>
        {group && (
          <div className="mt-1 truncate text-center text-[10px] text-muted">
            {group}
            {m.venue ? ` · ${m.venue}` : ''}
          </div>
        )}
      </div>
      <div className="col-start-2 text-center text-[11px] sm:col-start-auto sm:text-right">
        <Status match={m} votes={votes} me={me} />
      </div>
    </Link>
  )
}

function Status({ match: m, votes, me }: { match: Match; votes: Vote[]; me: string | null }) {
  if (m.status !== 'finished') {
    const { yes, need, missing } = attendanceInfo(m)
    return missing > 0 ? (
      <span className="font-bold text-amber-500">
        {yes}/{need} · {missing} eksik
      </span>
    ) : (
      <span className="text-brand">Kadro tamam</span>
    )
  }
  if (isRevealed(m, votes)) return <span className="text-muted">{matchVotes(votes, m.id).length ? 'Ratingler hazır' : 'Maç bitti'}</span>
  const prog = votingProgress(m, votes, me)
  const needsMyVote = !!me && participants(m).includes(me) && !prog.iVoted
  return needsMyVote ? (
    <span className="bg-brand px-1.5 py-0.5 text-[10px] font-extrabold tracking-[0.12em] text-black">OY VER</span>
  ) : (
    <span className="text-muted">
      Oylama {prog.done}/{prog.total}
    </span>
  )
}
