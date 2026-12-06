import { Link } from 'react-router-dom'
import { usePlayerMap, useStore } from '../../store/StoreContext'
import { matchMvp, matchRatings, score } from '../../lib/stats'
import { formatShortDate } from '../../lib/utils'
import type { Match } from '../../types'
import { Avatar, RatingBadge } from '../ui'

/** Gruplarımdaki ratingleri açılmış son maç (tasarım 6A): dev skor, maçın oyuncusu, benim ratingim */
export default function LastMatchCard({ match }: { match: Match }) {
  const { data } = useStore()
  const players = usePlayerMap()
  const s = score(match)
  const mvp = matchMvp(match, data.votes)
  const mvpPlayer = mvp ? players.get(mvp.playerId) : undefined
  const mine = data.currentUserId ? matchRatings(match, data.votes).get(data.currentUserId)?.rating : undefined

  return (
    <Link to={`/mac/${match.id}`} className="block border border-white/12 p-5 hover:bg-white/3">
      <div className="flex justify-between text-[10px] font-extrabold uppercase tracking-[0.18em] text-white/55">
        <span>Son maç</span>
        <span>{formatShortDate(match.date)}</span>
      </div>
      <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <Team name={match.teamA.name} color={match.teamA.color} win={s.a >= s.b} />
        <div className="font-display text-[52px] tabular-nums">
          {s.a}
          <span className="text-white/30">–</span>
          {s.b}
        </div>
        <Team name={match.teamB.name} color={match.teamB.color} win={s.b >= s.a} right />
      </div>
      {mvp && mvpPlayer && (
        <div className="mt-4 flex items-center gap-2.5 border-t border-white/12 pt-3.5">
          <Avatar player={mvpPlayer} size={30} color="#374df5" />
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-brand">Maçın oyuncusu</div>
            <div className="truncate text-[13px] font-bold">{mvpPlayer.name}</div>
          </div>
          <RatingBadge value={mvp.rating} size="sm" />
        </div>
      )}
      {mine != null && (
        <div className="mt-2.5 flex items-center justify-between text-xs text-muted">
          Senin ratingin <RatingBadge value={mine} size="sm" />
        </div>
      )}
    </Link>
  )
}

const Team = ({ name, color, win, right }: { name: string; color: string; win: boolean; right?: boolean }) => (
  <div className={`min-w-0 ${right ? 'text-right' : ''}`}>
    <span className="inline-block h-3.5 w-3.5 border border-black/20" style={{ background: color }} />
    <span className={`mt-2 block truncate text-xs ${win ? 'font-bold' : 'text-muted'}`}>{name}</span>
  </div>
)
