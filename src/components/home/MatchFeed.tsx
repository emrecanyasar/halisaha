import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../../store/StoreContext'
import MatchRow from '../MatchRow'
import { EmptyState, Icon, Tabs } from '../ui'
import { formatDayHeader } from '../../lib/utils'
import { adminGroups, isMember, visibleGroups } from '../../lib/groups'
import type { Match } from '../../types'

type Tab = 'upcoming' | 'finished'

const ALL = '__all__'
const MINE = '__mine__'

/** Maç listesi: grup filtresi, yaklaşan / biten sekmeleri.
 *  landing: tanıtım sayfasındaki köşesiz görünüm (kare çipler, sağda YAKLAŞAN/BİTEN, gün gün tek panel) */
export default function MatchFeed({ landing = false }: { landing?: boolean }) {
  const { data } = useStore()
  const [tab, setTab] = useState<Tab>('upcoming')
  const [filter, setFilter] = useState<string>(ALL)
  const loggedIn = !!data.currentUserId && data.players.some((p) => p.id === data.currentUserId)
  const canCreate = adminGroups(data).length > 0

  const { upcoming, finished, chips, groupName } = useMemo(() => {
    const groups = visibleGroups(data)
    const byId = new Map(groups.map((g) => [g.id, g]))
    const mine = groups.filter((g) => isMember(g, data.currentUserId))
    const chips = [
      { id: ALL, name: 'Tüm gruplar' },
      ...(mine.length ? [{ id: MINE, name: 'Gruplarım' }] : []),
      ...[...groups].sort((a, b) => Number(isMember(b, data.currentUserId)) - Number(isMember(a, data.currentUserId)) || a.name.localeCompare(b.name, 'tr')).map((g) => ({ id: g.id, name: g.name })),
    ]
    const show = (m: Match) =>
      byId.has(m.groupId) && (filter === ALL || (filter === MINE ? mine.some((g) => g.id === m.groupId) : m.groupId === filter))
    const visible = data.matches.filter(show)
    const key = (m: Match) => m.date + m.time
    const upcoming = visible.filter((m) => m.status === 'planned').sort((a, b) => (key(a) < key(b) ? -1 : 1))
    const finished = visible.filter((m) => m.status === 'finished').sort((a, b) => (key(a) < key(b) ? 1 : -1))
    return { upcoming, finished, chips, groupName: (id: string) => byId.get(id)?.name }
  }, [data, filter])

  const list = tab === 'upcoming' ? upcoming : finished
  const days = useMemo(() => {
    const g = new Map<string, Match[]>()
    for (const m of list) g.set(m.date, [...(g.get(m.date) ?? []), m])
    return [...g.entries()]
  }, [list])

  if (landing) return <LandingFeed {...{ tab, setTab, filter, setFilter, chips, upcoming, finished, days, groupName }} votes={data.votes} me={data.currentUserId} />

  return (
    <div className="mt-2">
      {(
      <div className="flex items-center justify-between px-4 pt-4 lg:px-0">
        <h2 className="text-xl font-extrabold">Maçlar</h2>
        {canCreate && (
          <Link to="/mac/yeni" className="btn-primary">
            <Icon name="plus" size={18} /> Maç oluştur
          </Link>
        )}
      </div>
      )}

      {/* Grup filtresi */}
      <div className="mt-3 flex gap-2 overflow-x-auto px-4 pb-1 lg:px-0">
        {chips.map((c) => (
          <button
            key={c.id}
            onClick={() => setFilter(c.id)}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
              filter === c.id ? 'border-brand bg-brand text-white' : 'border-line bg-surface text-muted hover:text-ink'
            }`}
          >
            {c.name}
          </button>
        ))}
      </div>

      <div className="mt-2">
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'upcoming', label: 'Yaklaşan', badge: <Count n={upcoming.length} /> },
            { id: 'finished', label: 'Biten', badge: <Count n={finished.length} /> },
          ]}
        />
      </div>

      <div className="space-y-4 p-4 lg:px-0">
        {days.length === 0 && (
          <EmptyState
            title={tab === 'upcoming' ? 'Planlanmış maç yok' : 'Henüz biten maç yok'}
            text={
              tab === 'upcoming'
                ? canCreate
                  ? 'Gün ve saati belirleyip kadroyu kur.'
                  : loggedIn
                    ? 'Bir gruba katıl ya da kendi grubunu kur.'
                    : undefined
                : undefined
            }
            action={
              tab === 'upcoming' &&
              (canCreate ? (
                <Link to="/mac/yeni" className="btn-primary">Maç oluştur</Link>
              ) : loggedIn ? (
                <Link to="/gruplarim" className="btn-primary">Gruplarım</Link>
              ) : null)
            }
          />
        )}
        {days.map(([date, ms]) => (
          <section key={date} className="card overflow-hidden">
            <div className="border-b border-line bg-surface-2/60 px-4 py-2 text-xs font-semibold capitalize text-muted">{formatDayHeader(date)}</div>
            <div className="divide-y divide-line">
              {ms.map((m) => (
                <MatchRow key={m.id} match={m} votes={data.votes} currentUserId={data.currentUserId} group={groupName(m.groupId)} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}

const Count = ({ n }: { n: number }) => <span className="rounded-full bg-surface-2 px-1.5 text-[11px] text-muted">{n}</span>

type FeedProps = {
  tab: Tab
  setTab: (t: Tab) => void
  filter: string
  setFilter: (id: string) => void
  chips: { id: string; name: string }[]
  upcoming: Match[]
  finished: Match[]
  days: [string, Match[]][]
  groupName: (id: string) => string | undefined
  votes: ReturnType<typeof useStore>['data']['votes']
  me: string | null
}

/** Tanıtım sayfası (tasarım M4 + F1): kare grup çipleri, sağda sayılı YAKLAŞAN / BİTEN, gün başlıklı tek panel */
function LandingFeed({ tab, setTab, filter, setFilter, chips, upcoming, finished, days, groupName, votes, me }: FeedProps) {
  return (
    <div>
      <div className="flex flex-col gap-4 border-b border-white/10 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="-mx-5 flex gap-2 overflow-x-auto px-5 lg:mx-0 lg:px-0">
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
        <div className="flex shrink-0 gap-5 text-xs font-extrabold uppercase tracking-[0.12em]">
          {([['upcoming', 'Yaklaşan', upcoming.length], ['finished', 'Biten', finished.length]] as const).map(([id, label, n]) => (
            <button key={id} onClick={() => setTab(id)} className={tab === id ? 'text-brand' : 'text-white/50 hover:text-white'}>
              {label} {n}
            </button>
          ))}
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
