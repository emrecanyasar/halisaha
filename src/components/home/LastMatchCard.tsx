import { Link } from 'react-router-dom'
import { usePlayerMap, useStore } from '../../store/StoreContext'
import { matchMvp, matchRatings, score } from '../../lib/stats'
import { formatShortDate } from '../../lib/utils'
import type { Match } from '../../types'
import { Avatar, RatingBadge } from '../ui'

/** Gruplarımdaki ratingleri açılmış son maç: skor, maçın oyuncusu, benim ratingim */
export default function LastMatchCard({ match }: { match: Match }) {
  const { data } = useStore()
  const players = usePlayerMap()
  const s = score(match)
  const mvp = matchMvp(match, data.votes)
  const mvpPlayer = mvp ? players.get(mvp.playerId) : undefined
  const mine = data.currentUserId ? matchRatings(match, data.votes).get(data.currentUserId)?.rating : undefined

  return (
    <Link to={`/mac/${match.id}`} className="card block p-4 hover:bg-surface-2/50">
      <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted">
        <span>Son maç</span>
        <span className="normal-case tracking-normal">{formatShortDate(match.date)}</span>
      </div>
      <div className="mt-2.5 space-y-1 text-sm">
        {([['A', s.a, s.b], ['B', s.b, s.a]] as const).map(([side, mine, theirs]) => {
          const t = side === 'A' ? match.teamA : match.teamB
          return (
            <div key={side} className="flex items-center gap-2">
              <span className="h-3 w-3 shrink-0 rounded-sm border border-black/10" style={{ background: t.color }} />
              <span className={`flex-1 truncate ${mine >= theirs ? 'font-bold' : 'text-muted'}`}>{t.name}</span>
              <span className={`tabular-nums ${mine >= theirs ? 'font-extrabold' : 'text-muted'}`}>{mine}</span>
            </div>
          )
        })}
      </div>
      {mvp && mvpPlayer && (
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-blue-50 px-2.5 py-2">
          <Avatar player={mvpPlayer} size={26} color="#374df5" />
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-700">⭐ Maçın oyuncusu</div>
            <div className="truncate text-xs font-bold">{mvpPlayer.name}</div>
          </div>
          <RatingBadge value={mvp.rating} size="sm" />
        </div>
      )}
      {mine != null && (
        <div className="mt-2 flex items-center justify-between text-xs">
          <span className="text-muted">Senin ratingin</span>
          <RatingBadge value={mine} size="sm" />
        </div>
      )}
    </Link>
  )
}
