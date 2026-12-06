import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../../store/StoreContext'
import { playerSummary } from '../../lib/stats'
import { fmtGeneral, ratingColor } from '../../lib/utils'
import type { Player } from '../../types'
import { cardTier } from '../PlayerCard'
import { Avatar, RatingBadge } from '../ui'

/** Küçük oyuncu kartı: genel rating, kart seviyesi, sezon özeti ve son 5 maç */
export default function MyCardMini({ player }: { player: Player }) {
  const { data } = useStore()
  const s = useMemo(() => playerSummary(data, player), [data, player])
  const rated = s.generalMatches > 0
  const tier = cardTier(rated ? s.general * 10 : null)
  const last = s.form.slice(-5)

  return (
    <Link to={`/oyuncu/${player.id}`} className="card block p-4 hover:bg-surface-2/50">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Kartım</div>
      <div className="mt-2.5 flex items-center gap-3">
        <div className="rounded-full p-0.5" style={{ background: tier.bg }}>
          <Avatar player={player} size={44} color="#16a34a" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-2xl font-black leading-none tabular-nums" style={{ color: ratingColor(s.general) }}>
            {fmtGeneral(s.general)}
          </div>
          <div className="mt-1 text-[11px] font-semibold text-muted">{tier.name} kart</div>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-1 text-center text-[10px] sm:text-[11px]">
        <Mini label="Maç" value={s.matches} />
        <Mini label="G-B-M" value={`${s.wins}-${s.draws}-${s.losses}`} />
        <Mini label="Gol/Ast" value={`${s.goals}/${s.assists}`} />
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-end gap-1">
        <span className="mr-auto text-[11px] text-muted">Form</span>
        {last.length === 0 && <span className="text-[11px] text-muted">henüz maç yok</span>}
        {last.map((f) => (
          <RatingBadge key={f.match.id} value={f.rating} size="sm" />
        ))}
      </div>
    </Link>
  )
}

const Mini = ({ label, value }: { label: string; value: string | number }) => (
  <div className="rounded-lg bg-surface-2 py-1.5">
    <div className="font-extrabold tabular-nums text-ink">{value}</div>
    <div className="text-muted">{label}</div>
  </div>
)
