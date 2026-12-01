import { useEffect, useState } from 'react'
import { removeBackground } from '../lib/removeBg'
import { Icon } from './ui'
import { CUTOUT_FADE } from './PlayerCard'

/** Kırpılan kart fotoğrafının arka planını siler, kart zemininde önizletir; kullanıcı onaylayınca kaydeder */
export default function CutoutPreview({ blob, onBack, onSave }: { blob: Blob; onBack: () => void; onSave: (result: Blob) => void }) {
  const [cutout, setCutout] = useState<Blob | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    removeBackground(blob)
      .then((b) => alive && setCutout(b))
      .catch((err) => alive && setError(err instanceof Error ? err.message : 'Arka plan silinemedi.'))
    return () => {
      alive = false
    }
  }, [blob])

  useEffect(() => {
    if (!cutout) return
    const u = URL.createObjectURL(cutout)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [cutout])

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center" role="dialog" aria-modal aria-label="Kart fotoğrafı">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={onBack} />
      <div className="relative w-full max-w-sm overflow-hidden rounded-t-3xl border border-line bg-surface sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="font-bold">Kartta böyle görünecek</h2>
          <button onClick={onBack} className="rounded-full p-1.5 hover:bg-surface-2" aria-label="Geri">
            <Icon name="close" />
          </button>
        </div>
        <div className="space-y-3 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div
            className="relative mx-auto grid aspect-[9/10] w-60 place-items-end overflow-hidden rounded-2xl"
            style={{ background: 'linear-gradient(160deg,#f7e08f 0%,#e2bc58 45%,#c99a35 100%)' }}
          >
            {url && <img src={url} alt="Arka planı silinmiş fotoğraf" className="h-full w-full object-contain object-bottom" style={CUTOUT_FADE} />}
            {!url && !error && (
              <div className="absolute inset-0 grid place-items-center text-center text-sm font-semibold text-amber-950/80">
                Arka plan siliniyor…
                <span className="block text-[11px] font-normal">İlk seferde birkaç saniye sürebilir</span>
              </div>
            )}
            {error && <div className="absolute inset-0 grid place-items-center p-4 text-center text-sm font-semibold text-red-700">{error}</div>}
          </div>
          <p className="text-xs text-muted">
            Arka plan cihazında, fotoğraf hiçbir yere gönderilmeden siliniyor. Kenarlar iyi çıkmadıysa sade bir duvar önünde çekilmiş bir fotoğraf daha iyi sonuç verir.
          </p>
          <div className="flex gap-2">
            <button type="button" className="btn-ghost flex-1 py-3" onClick={onBack}>
              ← Kırpmaya dön
            </button>
            <button type="button" className="btn-primary flex-[2] py-3" disabled={!cutout} onClick={() => cutout && onSave(cutout)}>
              <Icon name="check" size={18} /> Kaydet
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
