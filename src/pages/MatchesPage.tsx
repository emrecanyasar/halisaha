import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../store/StoreContext'
import { Avatar, Icon } from '../components/ui'
import { fmtGeneral, ratingColor } from '../lib/utils'
import { playerSummary } from '../lib/stats'
import { adminGroups } from '../lib/groups'
import { lastRevealedMatch, nextMatch, pendingTasks, realGroups } from '../lib/home'
import Landing from '../components/home/Landing'
import MatchFeed from '../components/home/MatchFeed'
import NextMatchCard from '../components/home/NextMatchCard'
import PendingTasks from '../components/home/PendingTasks'
import MyCardMini from '../components/home/MyCardMini'
import LastMatchCard from '../components/home/LastMatchCard'
import QuickLinks from '../components/home/QuickLinks'
import type { Match, Player } from '../types'

/**
 * Ana sayfa. Giriş yapan üyeye kişisel panel (sıradaki maç, bekleyen işler, kartı, son maç, kısayollar),
 * altında maç akışı. Giriş yapmamış ziyaretçiye koyu tanıtım sayfası (Landing).
 */
export default function MatchesPage() {
  const { data } = useStore()
  const me = data.players.find((p) => p.id === data.currentUserId)
  const panel = useMemo(
    () => (me ? { next: nextMatch(data), tasks: pendingTasks(data), last: lastRevealedMatch(data), groups: realGroups(data) } : null),
    [data, me],
  )

  if (!me || !panel) return <Landing />
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-6">
      <div>
        <Dashboard me={me} panel={panel} />
        <MatchFeed />
      </div>
      <Sidebar me={me} last={panel.last} />
    </div>
  )
}

type Panel = { next: Match | null; tasks: ReturnType<typeof pendingTasks>; last: Match | null; groups: ReturnType<typeof realGroups> }

function Dashboard({ me, panel }: { me: Player; panel: Panel }) {
  const { data } = useStore()
  const { next, tasks, last, groups } = panel
  const canCreate = adminGroups(data).some((g) => !g.demo)
  const firstName = me.name.split(/\s+/)[0] ?? me.name

  return (
    <div className="space-y-3 px-4 pt-4 lg:px-0">
      <h1 className="text-xl font-extrabold">Merhaba {firstName}</h1>

      {groups.length === 0 ? (
        <div className="card p-4">
          <div className="font-bold">Henüz bir grupta değilsin</div>
          <p className="mt-1 text-sm text-muted">Kendi grubunu kur ya da arkadaşının davet koduyla katıl. Maçların, katılımın ve ratinglerin burada görünür.</p>
          <Link to="/gruplarim" className="btn-primary mt-3">
            <Icon name="users" size={18} /> Grup kur / katıl
          </Link>
        </div>
      ) : next ? (
        <NextMatchCard match={next} groupName={groups.length > 1 ? groups.find((g) => g.id === next.groupId)?.name : undefined} />
      ) : (
        <div className="card flex items-center gap-3 p-4">
          <Icon name="clock" className="text-muted" />
          <div className="flex-1 text-sm">
            <div className="font-semibold">Planlanmış maçın yok</div>
            <div className="text-xs text-muted">{canCreate ? 'Gün ve saati belirleyip üyeleri çağır.' : 'Yönetici maç oluşturunca burada görünecek.'}</div>
          </div>
          {canCreate && (
            <Link to="/mac/yeni" className="btn-primary py-2">
              <Icon name="plus" size={16} /> Maç
            </Link>
          )}
        </div>
      )}

      <PendingTasks tasks={tasks} />

      {/* Telefonda kartım ve son maç burada; masaüstünde sağ sütunda */}
      <div className={`grid gap-3 lg:hidden ${last ? 'grid-cols-2' : 'grid-cols-1'}`}>
        <MyCardMini player={me} />
        {last && <LastMatchCard match={last} />}
      </div>

      <QuickLinks />
    </div>
  )
}

/** Masaüstünde sağ sütun: kartım, son maç, gruplarımdaki sıralama */
function Sidebar({ me, last }: { me: Player; last: Match | null }) {
  return (
    <aside className="sticky top-20 hidden space-y-4 pt-4 lg:block">
      <MyCardMini player={me} />
      {last && <LastMatchCard match={last} />}
      <Ranking />
    </aside>
  )
}

/** Gruplarımdaki en yüksek genel ratingler */
function Ranking() {
  const { data } = useStore()
  const top = useMemo(() => {
    const ids = new Set(realGroups(data).flatMap((g) => g.memberIds))
    return data.players
      .filter((p) => ids.has(p.id))
      .map((p) => playerSummary(data, p))
      .filter((x) => x.generalMatches > 0)
      .sort((a, b) => b.general - a.general)
      .slice(0, 5)
  }, [data])
  if (top.length === 0) return null
  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="font-bold">En yüksek ratingler</h2>
        <span className="text-[11px] text-muted">gruplarım</span>
      </div>
            <div className="divide-y divide-line">
        {top.map((x, i) => (
          <Link key={x.player.id} to={`/oyuncu/${x.player.id}`} className={`flex items-center gap-3 px-4 py-2.5 hover:bg-surface-2 ${x.player.id === data.currentUserId ? 'bg-brand-soft' : ''}`}>
            <span className="w-4 text-xs font-semibold text-muted">{i + 1}</span>
            <Avatar player={x.player} size={30} />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{x.player.name}</span>
            <span className="text-sm font-extrabold tabular-nums" style={{ color: ratingColor(x.general) }}>{fmtGeneral(x.general)}</span>
          </Link>
        ))}
      </div>
    </div>
  )
}
