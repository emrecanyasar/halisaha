import { Link, useNavigate } from 'react-router-dom'
import { useStore } from '../../store/StoreContext'
import { realGroups } from '../../lib/home'
import { newRoomId } from '../../lib/arena/net'
import { REMOTE } from '../../lib/supabase'
import { Icon } from '../ui'

const tile = 'card flex flex-col items-center gap-1.5 px-2 py-3 text-center text-xs font-semibold hover:bg-surface-2'

/** Yan özelliklere kısayollar */
export default function QuickLinks() {
  const { data } = useStore()
  const nav = useNavigate()
  const groups = realGroups(data)
  const openAds = data.opponentAds.filter((a) => a.status === 'open').length
  const play = () => {
    // Tek grubu varsa doğrudan o grup için oda kur; birden çoksa grubunu seçsin
    if (groups.length === 1) nav(`/arena/${newRoomId()}?grup=${groups[0]!.id}`, { state: { host: true } })
    else nav('/gruplarim')
  }
  const showArena = REMOTE && groups.length > 0

  return (
    <div className={`grid gap-2 ${showArena ? 'grid-cols-3' : 'grid-cols-2'}`}>
      <Link to="/kadro" className={tile}>
        <Icon name="lineup" size={22} className="text-brand" />
        Kadro kur
      </Link>
      <Link to="/rakip" className={`${tile} relative`}>
        <Icon name="megaphone" size={22} className="text-brand" />
        Rakip bul
        {openAds > 0 && (
          <span className="absolute right-2 top-2 rounded-full bg-brand px-1.5 text-[10px] font-bold text-white">{openAds}</span>
        )}
      </Link>
      {showArena && (
        <button onClick={play} className={tile}>
          <Icon name="ball" size={22} className="text-brand" />
          Mini maç
        </button>
      )}
    </div>
  )
}
