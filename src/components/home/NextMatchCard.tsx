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
const shareMissing = async (m: Match, missing: number) => {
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

/** Panelin en üstü: sıradaki maç, geri sayım, katılım ve eksik sayısı */
export default function NextMatchCard({ match, groupName }: { match: Match; groupName?: string }) {
  const store = useStore()
  const me = store.data.currentUserId
  const now = useNow()
  const start = matchStart(match)
  const left = timeLeft(start.toISOString(), now)
  const { yes, need, missing } = attendanceInfo(match)
  const mine = me ? match.attendance?.[me] : undefined
  const pct = Math.min(100, (yes / need) * 100)

  return (
    <div className="card overflow-hidden">
      <Link to={`/mac/${match.id}`} className="block px-4 pt-4 hover:bg-surface-2/50">
        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider">
          <span className="text-brand">Sıradaki maçın</span>
          <span className={`rounded-full px-2 py-0.5 normal-case tracking-normal ${left ? 'bg-brand-soft text-brand' : 'bg-red-50 text-red-600'}`}>
            {left ? `${left} kaldı` : 'Maç başladı'}
          </span>
        </div>
        <div className="mt-3 flex items-center gap-2 text-lg font-extrabold leading-tight">
          <span className="h-3.5 w-3.5 shrink-0 rounded-sm border border-black/10" style={{ background: match.teamA.color }} />
          <span className="truncate">{match.teamA.name}</span>
          <span className="text-muted">–</span>
          <span className="truncate">{match.teamB.name}</span>
          <span className="h-3.5 w-3.5 shrink-0 rounded-sm border border-black/10" style={{ background: match.teamB.color }} />
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span className="flex items-center gap-1 capitalize">
            <Icon name="clock" size={13} /> {formatDayHeader(match.date)} · {match.time}
          </span>
          {match.venue && (
            <span className="flex items-center gap-1">
              <Icon name="pin" size={13} /> {match.venue}
            </span>
          )}
          {groupName && <span className="font-semibold text-ink/70">{groupName}</span>}
          <span>{match.playersPerSide}v{match.playersPerSide}</span>
        </div>
      </Link>

      <div className="px-4 pb-4 pt-3">
        <div className="flex items-center justify-between text-xs">
          <span className={yes >= need ? 'font-bold text-brand' : 'font-semibold'}>
            {yes}/{need} geliyor
          </span>
          {missing > 0 ? (
            <button onClick={() => shareMissing(match, missing)} className="flex items-center gap-1 font-semibold text-amber-700 hover:underline">
              {missing} kişi eksik · <Icon name="link" size={13} /> Paylaş
            </button>
          ) : (
            <span className="font-semibold text-brand">Kadro tamam</span>
          )}
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2">
          <div className={`h-full rounded-full ${missing ? 'bg-amber-500' : 'bg-brand'}`} style={{ width: `${pct}%` }} />
        </div>
        {me && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              onClick={() => store.setAttendance(match.id, me, mine === 'yes' ? null : 'yes')}
              className={`rounded-xl py-2.5 text-sm font-bold ${mine === 'yes' ? 'bg-brand text-white' : 'bg-surface-2 hover:bg-line'}`}
            >
              {mine === 'yes' ? '✓ Geliyorum' : 'Geliyorum'}
            </button>
            <button
              onClick={() => store.setAttendance(match.id, me, mine === 'no' ? null : 'no')}
              className={`rounded-xl py-2.5 text-sm font-bold ${mine === 'no' ? 'bg-red-600 text-white' : 'bg-surface-2 hover:bg-line'}`}
            >
              {mine === 'no' ? '✕ Gelmiyorum' : 'Gelmiyorum'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
