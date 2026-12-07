import { useRef, useState } from 'react'
import { useStore } from '../store/StoreContext'
import type { Group } from '../types'
import { Icon } from './ui'
import ImageCropper from './ImageCropper'

/** Grup kapak fotoğrafı yükleme / değiştirme / kaldırma (yönetici) */
export default function CoverPicker({ group }: { group: Group }) {
  const store = useStore()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Seçilen dosya önce kırpma ekranında açılır
  const [picked, setPicked] = useState<File | null>(null)
  const run = async (file: Blob | null) => {
    setBusy(true)
    setError(null)
    const err = await store.setGroupCover(group.id, file)
    setBusy(false)
    if (err) setError(err)
  }

  return (
    <div className="card overflow-hidden">
      <div
        className="on-media relative grid aspect-[4/1] place-items-center bg-cover bg-center"
        style={group.coverUrl ? { backgroundImage: `url(${group.coverUrl})` } : { backgroundImage: 'repeating-linear-gradient(90deg, #15803d 0 32px, #16a34a 32px 64px)' }}
      >
        {!group.coverUrl && <span className="rounded-full bg-black/30 px-3 py-1 text-xs font-semibold text-white">Kapak fotoğrafı yok</span>}
        {busy && <span className="absolute inset-0 grid place-items-center bg-black/40 text-sm font-bold text-white">Yükleniyor…</span>}
      </div>
      <div className="space-y-2 p-3">
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-ghost py-2 text-sm" disabled={busy} onClick={() => input.current?.click()}>
            <Icon name="plus" size={16} /> {group.coverUrl ? 'Kapağı değiştir' : 'Kapak yükle'}
          </button>
          {group.coverUrl && (
            <button type="button" className="py-2 text-sm font-semibold text-muted hover:text-red-600" disabled={busy} onClick={() => run(null)}>
              Kaldır
            </button>
          )}
        </div>
        <p className="text-[11px] text-muted">Grup sayfasının başlığında görünür. Yükledikten sonra görünecek alanı kaydırıp yakınlaştırarak seçebilirsin.</p>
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
          if (f) setPicked(f)
        }}
      />
      {picked && (
        <ImageCropper
          file={picked}
          aspect={4}
          outWidth={1600}
          title="Kapak fotoğrafını ayarla"
          onCancel={() => setPicked(null)}
          onDone={(blob) => {
            setPicked(null)
            void run(blob)
          }}
        />
      )}
    </div>
  )
}
