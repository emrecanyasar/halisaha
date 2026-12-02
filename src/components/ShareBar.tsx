import { useState } from 'react'
import { usePlayerMap } from '../store/StoreContext'
import { formatDayHeader, ratingColor } from '../lib/utils'
import { downloadPng, renderMatchPng, sharePng } from '../lib/matchImage'
import type { Match } from '../types'
import { Icon } from './ui'

/** Kadro görselini paylaş (telefonda WhatsApp vb. paylaşım menüsü) ya da indir */
export default function ShareBar({ match, ratings }: { match: Match; ratings: Map<string, number> }) {
  const players = usePlayerMap()
  const [busy, setBusy] = useState<'share' | 'download' | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const fileName = `kadro-${match.teamA.name}-${match.teamB.name}-${match.date}.png`.replace(/\s+/g, '-').toLocaleLowerCase('tr')

  const run = async (kind: 'share' | 'download') => {
    setBusy(kind)
    setNote(null)
    try {
      const blob = await renderMatchPng({ match, players, ratings, dayLabel: formatDayHeader(match.date), ratingColor })
      if (kind === 'download') {
        downloadPng(blob, fileName)
        setNote('Görsel indirildi.')
      } else {
        const text = `${match.teamA.name} – ${match.teamB.name} · ${formatDayHeader(match.date)} ${match.time}${match.venue ? ` · ${match.venue}` : ''}\n${window.location.href}`
        const r = await sharePng(blob, fileName, text)
        if (r === 'downloaded') setNote("Bu cihazda doğrudan paylaşım yok; görsel indirildi, WhatsApp'tan gönderebilirsin.")
      }
    } catch {
      setNote('Görsel oluşturulamadı. Tekrar dene.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <button className="btn-primary py-2" disabled={!!busy} onClick={() => run('share')}>
        <Icon name="link" size={16} /> {busy === 'share' ? 'Hazırlanıyor…' : 'Kadroyu paylaş (WhatsApp)'}
      </button>
      <button className="btn-ghost py-2" disabled={!!busy} onClick={() => run('download')}>
        <Icon name="download" size={16} /> {busy === 'download' ? 'Hazırlanıyor…' : 'Görseli indir'}
      </button>
      {note && <span className="basis-full text-center text-xs text-muted">{note}</span>}
    </div>
  )
}
