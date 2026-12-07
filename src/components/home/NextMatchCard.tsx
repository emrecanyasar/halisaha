import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../../store/StoreContext'
import { attendanceInfo, matchStart } from '../../lib/home'
import { formatDayHeader, timeLeft } from '../../lib/utils'
import type { Match } from '../../types'
import { Icon } from '../ui'

/** Dakikada bir yenilenen şimdiki zaman (geri sayım için) */
const useNow = () => {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(id)
  }, [])
  return now
}

/** "Eksik var" mesajını telefonda paylaşım menüsüyle, masaüstünde WhatsApp Web ile gönderir */
export const shareMissing = async (m: Match, missing: number) => {
  const link = `${window.location.origin}${window.location.pathname}#/mac/${m.id}`
  const when = `${formatDayHeader(m.date)} ${m.time}`
  const text = `${m.teamA.name} – ${m.teamB.name} · ${when}${m.venue ? ` · ${m.venue}` : ''}\n${missing} kişi eksik, gelen var mı?`
  const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> }
  if (nav.share && matchMedia('(pointer: coarse)').matches) {
    await nav.share({ text, url: link }).catch(() => {})
    return
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${link}`)}`, '_blank', 'noopener')
}

/** "CUM", "12", "ARA" gibi bilet tarih parçaları */
const ticketDate = (d: Date) => ({
  weekday: d.toLocaleDateString('tr-TR', { weekday: 'short' }).replace('.', '').toLocaleUpperCase('tr-TR'),
  day: d.getDate(),
  month: d.toLocaleDateString('tr-TR', { month: 'short' }).replace('.', '').toLocaleUpperCase('tr-TR'),
})

/** Sıradaki maç (tasarım 3C): bilet şeridi, geri sayım, gelen oyuncu noktaları, katılım düğmeleri */
export default function NextMatchCard({ match, groupName }: { match: Match; groupName?: string }) {
  const store = useStore()
  const me = store.data.currentUserId
  const now = useNow()
  const start = matchStart(match)
  const left = timeLeft(start.toISOString(), now)
  const { yes, need, missing } = attendanceInfo(match)
  const mine = me ? match.attendance?.[me] : undefined
  const t = ticketDate(start)

  return (
    <div className="border border-white/15">
      <Link to={`/mac/${match.id}`} className="flex hover:bg-white/3">
        <div className="flex w-24 shrink-0 flex-col items-center justify-center bg-brand py-4 text-black">
          <span className="text-[11px] font-extrabold tracking-[0.16em]">{t.weekday}</span>
          <span className="font-display text-[44px]">{t.day}</span>
          <span className="text-[11px] font-extrabold tracking-[0.16em]">{t.month}</span>
        </div>
        <div className="min-w-0 flex-1 border-l-2 border-dashed border-black px-4 py-4">
          <div className="font-display text-[28px]">{match.time}</div>
          <div className="mt-2.5 truncate text-sm font-bold">
            {match.teamA.name} – {match.teamB.name}
          </div>
          <div className="mt-1 truncate text-xs text-muted">
            {[match.venue, groupName, `${match.playersPerSide}v${match.playersPerSide}`].filter(Boolean).join(' · ')}
          </div>
          <div className={`mt-2.5 text-[10px] font-extrabold uppercase tracking-[0.16em] ${left ? 'text-brand' : 'text-red-500'}`}>
            {left ? `${left} kaldı` : 'Maç başladı'}
          </div>
        </div>
      </Link>

      <div className="border-t border-white/15 px-4 py-4">
        {/* Her nokta bir oyuncu yeri: dolu = geliyor, kesikli = boş */}
        <div className="flex flex-wrap gap-1.5" aria-label={`${yes}/${need} geliyor`}>
          {Array.from({ length: need }, (_, i) =>
            i < yes ? (
              <span key={i} className="h-3.5 w-3.5 rounded-full bg-brand" />
            ) : (
              <span key={i} className="h-3.5 w-3.5 rounded-full border-2 border-dashed border-white/30" />
            ),
          )}
        </div>
        <div className="mt-2 text-xs text-muted">
          {yes} geliyor ·{' '}
          {missing > 0 ? <span className="font-bold text-amber-500">{missing} kişi eksik</span> : <span className="font-bold text-brand">Kadro tamam</span>}
        </div>
        {me && (
          <div className="mt-3.5 grid grid-cols-[1fr_1fr_44px] gap-2">
            <button
              onClick={() => store.setAttendance(match.id, me, mine === 'yes' ? null : 'yes')}
              className={`py-3 text-[11px] font-extrabold uppercase tracking-[0.12em] ${mine === 'yes' ? 'bg-brand text-black' : 'border border-white/20 hover:border-brand'}`}
            >
              {mine === 'yes' ? '✓ Geliyorum' : 'Geliyorum'}
            </button>
            <button
              onClick={() => store.setAttendance(match.id, me, mine === 'no' ? null : 'no')}
              className={`py-3 text-[11px] font-extrabold uppercase tracking-[0.12em] ${mine === 'no' ? 'on-media bg-red-600 text-white' : 'border border-white/20 hover:border-red-500'}`}
            >
              {mine === 'no' ? '✕ Gelmiyorum' : 'Gelmiyorum'}
            </button>
            <button
              onClick={() => shareMissing(match, missing)}
              aria-label="Maçı paylaş"
              title={missing > 0 ? `${missing} kişi eksik · paylaş` : 'Paylaş'}
              className="grid place-items-center border border-white/20 hover:border-brand hover:text-brand"
            >
              <Icon name="link" size={16} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
