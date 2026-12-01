import { useRef, useState } from 'react'
import { useStore } from '../store/StoreContext'
import type { Player } from '../types'
import { Avatar, Icon } from './ui'

/** Oyuncu fotoğrafı yükleme / değiştirme / kaldırma. Fotoğraf kare kırpılıp küçültülür. */
export default function PhotoPicker({ player }: { player: Player }) {
  const store = useStore()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = async (file: File | null) => {
    setBusy(true)
    setError(null)
    const err = await store.setPlayerPhoto(player.id, file)
    setBusy(false)
    if (err) setError(err)
  }

  return (
    <div className="flex items-center gap-4">
      <div className="relative">
        <Avatar player={player} size={72} color="#16a34a" />
        {busy && <span className="absolute inset-0 grid place-items-center rounded-full bg-black/40 text-[11px] font-bold text-white">Yükleniyor</span>}
      </div>
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-ghost py-2 text-sm" disabled={busy} onClick={() => input.current?.click()}>
            <Icon name="plus" size={16} /> {player.photoUrl ? 'Fotoğrafı değiştir' : 'Fotoğraf yükle'}
          </button>
          {player.photoUrl && (
            <button type="button" className="py-2 text-sm font-semibold text-muted hover:text-red-600" disabled={busy} onClick={() => run(null)}>
              Kaldır
            </button>
          )}
        </div>
        <p className="text-[11px] text-muted">Kartında ve listelerde görünür. Yüzünün ortada olduğu bir fotoğraf seç; kare kırpılır.</p>
        {error && <p className="text-xs font-medium text-red-600">{error}</p>}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void run(f)
        }}
      />
    </div>
  )
}
