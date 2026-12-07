import type { CSSProperties, ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useStore } from '../../store/StoreContext'
import { realGroups } from '../../lib/home'
import { newRoomId } from '../../lib/arena/net'
import { REMOTE } from '../../lib/supabase'
import { DOTS, PHOTO, PITCH } from './Landing'

const photo = (pos: string, size: string): CSSProperties => ({
  backgroundImage: `linear-gradient(180deg, rgba(0,0,0,.15), rgba(0,0,0,.7)), url(${PHOTO})`,
  backgroundPosition: pos,
  backgroundSize: size,
})

/** Yan özelliklere kısayollar (tasarım 7A): tanıtım sayfasındaki kare kartların aynısı */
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
    <section>
      <h2 className="mb-3 text-[11px] font-extrabold uppercase tracking-[0.18em] text-muted">Kısayollar</h2>
      <div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0">
        <Tile title={<>KADRO<br />KUR</>} label="Dengeli iki takım" bg={PITCH} to="/kadro">
          {DOTS.map(([x, y, c], i) => (
            <span key={i} className="absolute h-3.5 w-3.5 rounded-full border-2 border-black/40" style={{ left: `${x}%`, top: `${y}%`, background: c, transform: 'translate(-50%,-50%)' }} />
          ))}
        </Tile>
        <Tile title={<>RAKİP<br />BUL</>} label="İlan aç · Maç ayarla" bg={photo('62% 48%', '300%')} to="/rakip">
          {openAds > 0 && (
            <span className="absolute right-3 top-3 bg-brand px-2.5 py-1 text-[10px] font-extrabold tracking-[0.14em] text-black">{openAds} AÇIK İLAN</span>
          )}
        </Tile>
        {showArena && <Tile title={<>MİNİ<br />MAÇ</>} label="Grubunla canlı oyna" bg={photo('12% 55%', '260%')} onClick={play} />}
      </div>
    </section>
  )
}

function Tile({ title, label, bg, to, onClick, children }: { title: ReactNode; label: string; bg: CSSProperties; to?: string; onClick?: () => void; children?: ReactNode }) {
  const body = (
    <>
      <div className="on-media relative grid aspect-square max-h-64 w-full place-items-center overflow-hidden bg-cover transition duration-300 group-hover:brightness-110" style={bg}>
        {children}
        <span className="relative text-center font-display text-[38px] text-white drop-shadow-[0_2px_12px_rgba(0,0,0,.5)]">{title}</span>
      </div>
      <div className="mt-3 text-left text-[11px] font-bold uppercase tracking-[0.18em] text-brand">{label}</div>
    </>
  )
  const cls = 'group block w-[70%] shrink-0 snap-start sm:w-auto'
  return to ? (
    <Link to={to} className={cls}>{body}</Link>
  ) : (
    <button onClick={onClick} className={cls}>{body}</button>
  )
}
