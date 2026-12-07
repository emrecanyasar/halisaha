import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../../store/StoreContext'
import { playerSummary } from '../../lib/stats'
import { POSITION_LABELS } from '../../lib/constants'
import { fmtGeneral, fmtMatch, ratingColor } from '../../lib/utils'
import type { Player } from '../../types'
import { cardTier } from '../PlayerCard'
import { Avatar } from '../ui'

/** Form şeridinde gösterilen maç sayısı; oynanmamış yerler gri kalır */
const FORM_SLOTS = 5

/** Kartım (tasarım 5F): kart seviyesi halkalı fotoğraf, genel güç, sezon özeti ve son maç puanları */
export default function MyCardMini({ player }: { player: Player }) {
  const { data } = useStore()
  const s = useMemo(() => playerSummary(data, player), [data, player])
  const rated = s.generalMatches > 0
  const tier = cardTier(rated ? s.general * 10 : null)
  const last = s.form.slice(-FORM_SLOTS)

  return (
    <Link to={`/oyuncu/${player.id}`} className="block border border-line bg-surface p-5 hover:bg-white/3">
      <div className="flex items-center gap-3.5">
        <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full" style={{ background: tier.bg }} title={`${tier.name} kart`}>
          <Avatar player={player} size={58} color="#16a34a" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-extrabold">{player.name}</div>
          <div className="mt-1 truncate text-[10px] font-extrabold uppercase tracking-[0.16em] text-muted">
            {POSITION_LABELS[player.position]} · {tier.name}
          </div>
        </div>
        <div className="font-display text-[52px] tabular-nums" style={{ color: rated ? ratingColor(s.general) : undefined }} title="Genel güç">
          {rated ? fmtGeneral(s.general) : '–'}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-3 border-t border-line pt-3">
        <Stat value={`${s.wins}-${s.draws}-${s.losses}`} label="G-B-M" />
        <Stat value={s.goals} label="Gol" border />
        <Stat value={s.assists} label="Asist" border />
      </div>

      <div className="mt-4 flex items-center gap-1.5">
        <span className="mr-auto text-[10px] font-extrabold uppercase tracking-[0.16em] text-muted">Son maçlar</span>
        {Array.from({ length: FORM_SLOTS }, (_, i) => {
          // Eskiden yeniye: boş yerler başta, son oynanan maç en sağda
          const f = last[i - (FORM_SLOTS - last.length)]
          return f?.rating != null ? (
            <span
              key={f.match.id}
              className="on-media grid h-6 min-w-10 place-items-center px-1 text-xs font-black tabular-nums text-white"
              style={{ background: ratingColor(f.rating) }}
              title={`${f.match.teamA.name} – ${f.match.teamB.name}`}
            >
              {fmtMatch(f.rating)}
            </span>
          ) : (
            <span key={f?.match.id ?? `bos-${i}`} className="grid h-6 min-w-10 place-items-center bg-surface-2 text-xs font-black text-white/25">
              –
            </span>
          )
        })}
      </div>
    </Link>
  )
}

const Stat = ({ value, label, border }: { value: string | number; label: string; border?: boolean }) => (
  <div className={border ? 'border-l border-line pl-3' : ''}>
    <div className="text-base font-extrabold tabular-nums">{value}</div>
    <div className="mt-0.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">{label}</div>
  </div>
)
