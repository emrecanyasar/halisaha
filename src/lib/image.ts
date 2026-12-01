/**
 * Yüklenen fotoğrafı tarayıcıda küçültür ve JPEG'e çevirir (depolama ve indirme hızlı kalsın).
 * square: ortadan kare kırpar (oyuncu fotoğrafı). Aksi hâlde en/boy oranını korur.
 */
export async function resizeImage(file: File, opts: { max: number; square?: boolean; quality?: number }): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('Lütfen bir resim dosyası seç.')
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image()
      i.onload = () => resolve(i)
      i.onerror = () => reject(new Error('Resim açılamadı. Başka bir dosya dene.'))
      i.src = url
    })
    let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight
    if (opts.square) {
      const s = Math.min(sw, sh)
      sx = (sw - s) / 2
      sy = (sh - s) / 2
      sw = sh = s
    }
    const scale = Math.min(1, opts.max / Math.max(sw, sh))
    const w = Math.round(sw * scale), h = Math.round(sh * scale)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Resim işlenemedi.')
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', opts.quality ?? 0.85))
    if (!blob) throw new Error('Resim işlenemedi.')
    return blob
  } finally {
    URL.revokeObjectURL(url)
  }
}

export const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(new Error('Resim okunamadı.'))
    r.readAsDataURL(blob)
  })
