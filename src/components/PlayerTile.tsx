import type { Player } from '../types'
import { ratingColor } from '../lib/utils'
import { isCutout } from './PlayerCard'

/** Sahadaki etiket: kısa isimler tam, uzunlarda ilk kelime */
const shortName = (name: string) => (name.length <= 10 ? name : name.split(' ')[0]!)

/** Etiketin alt satırı: gol/asist varsa onlar, yoksa kaleci ya da takım adı */
export const tileSub = (p: Player, teamName: string, goals: number, assists: number) =>
  goals || assists
    ? [goals && `${goals} gol`, assists && `${assists} asist`].filter(Boolean).join(' · ')
    : p.position === 'KL'
      ? 'Kaleci'
      : teamName

/** Fotoğraf kırpmadaki baş-omuz siluetinin takım renginde dolu hali (fotoğrafı olmayan oyuncu) */
function Silhouette({ color }: { color: string }) {
  const light = color === '#f8fafc' || color === '#ffffff'
  return (
    <svg viewBox="0 0 100 110" className="h-full w-full drop-shadow-[0_3px_4px_rgba(0,0,0,.35)]" aria-hidden>
      <path
        d="M50 12 C38 12 31 21 31 33 C31 41 34 48 38 53 C39 56 39 59 37 62 C35 64 31 66 25 68 C14 72 7 80 5 92 L4 110 L96 110 L95 92 C93 80 86 72 75 68 C69 66 65 64 63 62 C61 59 61 56 62 53 C66 48 69 41 69 33 C69 21 62 12 50 12 Z"
        fill={color}
        stroke={light ? '#94a3b8' : 'rgba(0,0,0,.35)'}
        strokeWidth="1.5"
      />
    </svg>
  )
}

/**
 * Sahadaki oyuncu kartı (tasarım S1): üstte fotoğraf ya da takım renginde siluet, altında iki parçalı etiket.
 * Solda kutu: maç sonu puanı (rating renginde), yoksa forma numarası; sağda isim ve alt satır.
 * compact: stadyum sahasında sabit boyut (92 px kart, 72 px fotoğraf); değilse düz sahanın genişliğine göre (cqw) ölçeklenir.
 */
export default function PlayerTile({
  player, color, rating, label, sub, mvp, ring = '', compact,
}: { player: Player; color: string; rating?: number; label: string | number; sub: string; mvp: boolean; ring?: string; compact?: boolean }) {
  const photo = player.photoUrl
  const sz = compact
    ? { fig: 'size-[72px] -mb-[5px]', box: 'w-[32px] text-[13px]', name: 'text-[12px]', sub: 'text-[10px]' }
    : { fig: 'size-[clamp(52px,19cqw,96px)] -mb-[clamp(4px,1.5cqw,8px)]', box: 'w-[32%] text-[clamp(12px,3.6cqw,16px)]', name: 'text-[clamp(10px,3cqw,14px)]', sub: 'text-[clamp(8px,2.4cqw,11px)]' }
  return (
    <span className="flex w-full flex-col items-center">
      <span className={`relative z-0 block ${sz.fig}`}>
        {photo && isCutout(photo) ? (
          <img src={photo} alt="" draggable={false} className="pointer-events-none h-full w-full object-contain object-bottom drop-shadow-[0_4px_5px_rgba(0,0,0,.4)]" />
        ) : photo ? (
          <img src={photo} alt="" draggable={false} className="pointer-events-none h-full w-full rounded-full border-[3px] object-cover shadow-[0_4px_8px_rgba(0,0,0,.35)]" style={{ borderColor: color, objectPosition: '50% 28%' }} />
        ) : (
          <Silhouette color={color} />
        )}
        {mvp && (
          <span className="absolute -right-2.5 top-0 grid size-5 place-items-center rounded-full border-2 border-white bg-[#f5c518] text-black" title="Maçın oyuncusu">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z" />
            </svg>
          </span>
        )}
      </span>
      <span className={`relative z-10 flex w-full shadow-[0_4px_10px_rgba(0,0,0,.3)] ${ring}`}>
        <span
          className={`grid shrink-0 place-items-center font-display tabular-nums ${sz.box}`}
          style={rating != null ? { background: ratingColor(rating), color: '#fff' } : { background: '#fff', color: '#0b0c0e' }}
          title={rating != null ? 'Maç puanı' : 'Forma numarası'}
        >
          {rating != null ? rating.toFixed(1) : label}
        </span>
        <span className="min-w-0 flex-1 text-left">
          <span className={`block truncate bg-[#0b0c0e] px-1.5 py-0.5 font-bold leading-tight text-white ${sz.name}`}>{shortName(player.name)}</span>
          <span className={`block truncate bg-white px-1.5 py-px font-semibold leading-tight text-slate-600 ${sz.sub}`}>{sub}</span>
        </span>
      </span>
    </span>
  )
}
