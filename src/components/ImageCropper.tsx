import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Icon } from './ui'

/**
 * Fotoğraf kırpma: kullanıcı fotoğrafı sürükleyerek kaydırır, kaydırıcı / fare tekerleği / iki parmakla
 * yakınlaştırır. Çerçevenin içi kesilip JPEG olarak döner.
 * guide="player": FIFA kartı gibi baş ve forma için yönlendirme çizgisi gösterir.
 */
export default function ImageCropper({
  file,
  aspect,
  outWidth,
  guide,
  title,
  onCancel,
  onDone,
}: {
  file: File
  /** genişlik / yükseklik */
  aspect: number
  outWidth: number
  guide?: 'player'
  title: string
  onCancel: () => void
  onDone: (blob: Blob) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [frame, setFrame] = useState({ w: 300, h: 300 })
  // zoom: 1 = fotoğraf çerçeveyi tam kaplar; x, y: fotoğraf merkezinin çerçeve merkezine uzaklığı (px)
  const [zoom, setZoom] = useState(1)
  const [pos, setPos] = useState({ x: 0, y: 0 })
  const [busy, setBusy] = useState(false)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ dist: number; zoom: number } | null>(null)
  const PAD = 20

  useEffect(() => {
    const u = URL.createObjectURL(file)
    setUrl(u)
    const i = new Image()
    i.onload = () => setImg(i)
    i.onerror = () => setError('Resim açılamadı. Başka bir dosya dene.')
    i.src = u
    return () => URL.revokeObjectURL(u)
  }, [file])

  // Çerçeve boyutu: kutunun genişliğine göre, en fazla 70vh yükseklik
  useLayoutEffect(() => {
    const fit = () => {
      const w = (box.current?.clientWidth ?? 320) - PAD * 2
      const maxH = window.innerHeight * 0.55
      let fw = w, fh = w / aspect
      if (fh > maxH) { fh = maxH; fw = fh * aspect }
      setFrame({ w: Math.round(fw), h: Math.round(fh) })
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [aspect])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  const base = img ? Math.max(frame.w / img.naturalWidth, frame.h / img.naturalHeight) : 1
  const scale = base * zoom
  const clamp = (p: { x: number; y: number }, z = zoom) => {
    if (!img) return p
    const s = base * z
    const mx = Math.max(0, (img.naturalWidth * s - frame.w) / 2)
    const my = Math.max(0, (img.naturalHeight * s - frame.h) / 2)
    return { x: Math.max(-mx, Math.min(mx, p.x)), y: Math.max(-my, Math.min(my, p.y)) }
  }
  const setZoomSafe = (z: number) => {
    const nz = Math.max(1, Math.min(4, z))
    setZoom(nz)
    setPos((p) => clamp({ x: (p.x * nz) / zoom, y: (p.y * nz) / zoom }, nz))
  }
  // Çerçeve boyutu değişince konumu sınırla
  useEffect(() => setPos((p) => clamp(p)), [frame.w, frame.h, img]) // eslint-disable-line react-hooks/exhaustive-deps

  const down = (e: React.PointerEvent) => {
    ;(e.target as Element).setPointerCapture?.(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      pinch.current = { dist: Math.hypot(a!.x - b!.x, a!.y - b!.y), zoom }
    }
  }
  const move = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId)
    if (!prev) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()]
      setZoomSafe((pinch.current.zoom * Math.hypot(a!.x - b!.x, a!.y - b!.y)) / pinch.current.dist)
      return
    }
    setPos((p) => clamp({ x: p.x + e.clientX - prev.x, y: p.y + e.clientY - prev.y }))
  }
  const up = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId)
    if (pointers.current.size < 2) pinch.current = null
  }

  const save = async () => {
    if (!img) return
    setBusy(true)
    try {
      const sw = frame.w / scale, sh = frame.h / scale
      const sx = img.naturalWidth / 2 - (frame.w / 2 + pos.x) / scale
      const sy = img.naturalHeight / 2 - (frame.h / 2 + pos.y) / scale
      const outW = Math.min(outWidth, Math.round(sw))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, outW)
      canvas.height = Math.max(1, Math.round(outW / aspect))
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Resim işlenemedi.')
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.86))
      if (!blob) throw new Error('Resim işlenemedi.')
      onDone(blob)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Resim işlenemedi.')
      setBusy(false)
    }
  }

  const boxH = frame.h + PAD * 2
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center" role="dialog" aria-modal aria-label={title}>
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative w-full max-w-lg overflow-hidden rounded-t-3xl border border-line bg-surface sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="font-bold">{title}</h2>
          <button onClick={onCancel} className="rounded-full p-1.5 hover:bg-surface-2" aria-label="Kapat">
            <Icon name="close" />
          </button>
        </div>
        <div className="space-y-3 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div
            ref={box}
            className="relative touch-none select-none overflow-hidden rounded-2xl bg-slate-900"
            style={{ height: boxH, cursor: 'grab' }}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onWheel={(e) => setZoomSafe(zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08))}
          >
            {url && img && (
              <img
                src={url}
                alt=""
                draggable={false}
                className="pointer-events-none absolute max-w-none"
                style={{
                  width: img.naturalWidth * scale,
                  height: img.naturalHeight * scale,
                  left: `calc(50% + ${pos.x - (img.naturalWidth * scale) / 2}px)`,
                  top: PAD + frame.h / 2 + pos.y - (img.naturalHeight * scale) / 2,
                }}
              />
            )}
            {/* Kırpılacak çerçeve; dışı karartılır */}
            <div
              className="pointer-events-none absolute rounded-xl border-2 border-white/90"
              style={{ width: frame.w, height: frame.h, top: PAD, left: `calc(50% - ${frame.w / 2}px)`, boxShadow: '0 0 0 9999px rgba(15,23,42,.6)' }}
            >
              {guide === 'player' && (
                <svg viewBox="0 0 100 110" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
                  {/* Vesikalık siluet: baş ve omuzlar; fotoğraftaki kişi bu şekle oturtulur */}
                  <path
                    d="M50 12 C38 12 31 21 31 33 C31 41 34 48 38 53 C39 56 39 59 37 62 C35 64 31 66 25 68 C14 72 7 80 5 92 L4 110 L96 110 L95 92 C93 80 86 72 75 68 C69 66 65 64 63 62 C61 59 61 56 62 53 C66 48 69 41 69 33 C69 21 62 12 50 12 Z"
                    fill="rgba(255,255,255,.16)"
                    stroke="rgba(255,255,255,.85)"
                    strokeWidth="0.7"
                    strokeDasharray="2.5 1.8"
                  />
                </svg>
              )}
            </div>
            {!img && !error && <div className="absolute inset-0 grid place-items-center text-sm text-white/80">Yükleniyor…</div>}
          </div>

          <div className="flex items-center gap-3">
            <button type="button" className="rounded-lg p-1.5 text-muted hover:bg-surface-2" onClick={() => setZoomSafe(zoom / 1.15)} aria-label="Uzaklaştır">
              <span className="block w-4 text-center text-lg font-bold leading-none">−</span>
            </button>
            <input
              type="range"
              min={1}
              max={4}
              step={0.01}
              value={zoom}
              onChange={(e) => setZoomSafe(Number(e.target.value))}
              className="flex-1"
              aria-label="Yakınlaştır"
            />
            <button type="button" className="rounded-lg p-1.5 text-muted hover:bg-surface-2" onClick={() => setZoomSafe(zoom * 1.15)} aria-label="Yakınlaştır">
              <span className="block w-4 text-center text-lg font-bold leading-none">+</span>
            </button>
          </div>
          <p className="text-xs text-muted">
            {guide === 'player'
              ? 'Vesikalık gibi: fotoğrafı sürükleyerek kaydır, kaydırıcıyla yakınlaştır. Başını ve omuzlarını kesikli siluetin içine oturt. Sonraki adımda arka plan silinir.'
              : 'Fotoğrafı sürükleyerek kaydır, kaydırıcıyla yakınlaştır. Çerçevenin içi kapak olur; başlık yazıları alt kısma gelir.'}
          </p>
          {error && <p className="text-sm font-medium text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button type="button" className="btn-ghost flex-1 py-3" onClick={onCancel}>
              Vazgeç
            </button>
            <button type="button" className="btn-primary flex-[2] py-3" onClick={save} disabled={!img || busy}>
              <Icon name="check" size={18} /> {busy ? 'Hazırlanıyor…' : guide === 'player' ? 'Devam' : 'Kırp ve kaydet'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
