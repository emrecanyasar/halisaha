import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../store/StoreContext'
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
import MobileHome from '../components/home/MobileHome'
import type { Match, Player } from '../types'

/**
 * Ana sayfa. Giriş yapan üyeye koyu panel: solda fikstür ve sonuçlar, altında sıradaki maç,
 * bekleyen işler ve kısayollar; sağda kartım, son maç ve sıralama.
 * Giriş yapmamış ziyaretçiye koyu tanıtım sayfası (Landing).
 */
export default function MatchesPage() {
  const { data } = useStore()
  const me = data.players.find((p) => p.id === data.currentUserId)
  const panel = useMemo(
    () => (me ? { next: nextMatch(data), tasks: pendingTasks(data), last: lastRevealedMatch(data), groups: realGroups(data) } : null),
    [data, me],
  )

  if (!me || !panel) return <Landing />
  // Telefon: MobileHome (tasarım U1 · S3 · P2 · F2 · İ1).
  // Masaüstü: solda fikstür, sıradaki maç ve kısayollar; sağda kartım, son maç, sıralama.
  return (
    <>
    {/* Telefon: sade panel (sıradaki maç, son maç performansı, fikstür) */}
    <div className="lg:hidden">
      <MobileHome me={me} />
    </div>
    <div className="hidden gap-8 pt-6 lg:flex lg:flex-row lg:flex-wrap lg:items-start">
      <div className="contents lg:flex lg:min-w-0 lg:flex-[999_1_560px] lg:flex-col lg:gap-10">
        <div className="order-3 min-w-0 lg:order-none">
          <MatchFeed />
        </div>
        <div className="order-1 lg:order-none">
          <Dashboard panel={panel} />
        </div>
        <div className="order-5 lg:order-none">
          <QuickLinks />
        </div>
      </div>
      <aside className="contents lg:sticky lg:top-20 lg:flex lg:w-auto lg:flex-[1_1_300px] lg:flex-col lg:gap-8">
        <div className="order-2 lg:order-none">
          <MyCardMini player={me} />
        </div>
        {panel.last && (
          <div className="order-4 lg:order-none">
            <LastMatchCard match={panel.last} />
          </div>
        )}
        <div className="order-6 lg:order-none">
          <Ranking />
        </div>
      </aside>
    </div>
    </>
  )
}

type Panel = { next: Match | null; tasks: ReturnType<typeof pendingTasks>; last: Match | null; groups: ReturnType<typeof realGroups> }

/** Sıradaki maç ve bekleyen işler yan yana (telefonda alt alta) */
function Dashboard({ panel }: { panel: Panel }) {
  const { data } = useStore()
  const { next, tasks, groups } = panel
  const canCreate = adminGroups(data).some((g) => !g.demo)

  return (
    <div className="grid items-start gap-6 sm:grid-cols-2">
      {groups.length === 0 ? (
        <div className="border border-white/15 p-5">
          <div className="font-display text-2xl">HENÜZ BİR GRUPTA DEĞİLSİN</div>
          <p className="mt-3 text-sm text-muted">Kendi grubunu kur ya da arkadaşının davet koduyla katıl. Maçların, katılımın ve ratinglerin burada görünür.</p>
          <Link to="/gruplarim" className="btn-hero mt-4 bg-brand text-black hover:brightness-110">Grup kur / katıl</Link>
        </div>
      ) : next ? (
        <NextMatchCard match={next} groupName={groups.length > 1 ? groups.find((g) => g.id === next.groupId)?.name : undefined} />
      ) : (
        <div className="border border-white/15 p-5">
          <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-muted">Sıradaki maç</div>
          <div className="mt-2 font-display text-2xl">PLANLANMIŞ MAÇIN YOK</div>
          <p className="mt-2 text-xs text-muted">{canCreate ? 'Gün ve saati belirleyip üyeleri çağır.' : 'Yönetici maç oluşturunca burada görünecek.'}</p>
          {canCreate && <Link to="/mac/yeni" className="btn-hero mt-4 bg-brand text-black hover:brightness-110">+ Maç oluştur</Link>}
        </div>
      )}
      <PendingTasks tasks={tasks} />
    </div>
  )
}

/** Gruplarımdaki en yüksek genel ratingler (tasarım 9C): rating çubuklu tablo */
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
    <div className="border border-line bg-surface">
      <div className="flex justify-between border-b border-line px-4 py-3.5 text-[11px] font-extrabold tracking-[0.16em]">
        <h2>EN YÜKSEK RATİNGLER</h2>
        <span className="text-muted">GRUPLARIM</span>
      </div>
      {top.map((x, i) => (
        <RankRow key={x.player.id} rank={i + 1} player={x.player} general={x.general} mine={x.player.id === data.currentUserId} last={i === top.length - 1} />
      ))}
    </div>
  )
}

function RankRow({ rank, player, general, mine, last }: { rank: number; player: Player; general: number; mine: boolean; last: boolean }) {
  const color = ratingColor(general)
  return (
    <Link to={`/oyuncu/${player.id}`} className={`block px-4 py-2.5 hover:bg-white/3 ${last ? '' : 'border-b border-line'} ${mine ? 'bg-brand-soft' : ''}`}>
      <div className="flex justify-between gap-3 text-[13px] font-bold">
        <span className="truncate">
          {rank} · {player.name}
          {mine && ' (sen)'}
        </span>
        <span className="tabular-nums" style={{ color }}>{fmtGeneral(general)}</span>
      </div>
      <div className="mt-1.5 h-1 bg-surface-2">
        <div className="h-1" style={{ width: `${Math.min(100, general * 10)}%`, background: color }} />
      </div>
    </Link>
  )
}
