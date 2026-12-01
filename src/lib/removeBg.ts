/**
 * Kart fotoğrafının arka planını tarayıcıda siler (fotoğraf hiçbir sunucuya gönderilmez).
 * Google MediaPipe "selfie segmenter" modeli kişiyi bulur; kişi dışı şeffaf yapılır.
 * Model ve çalıştırma motoru (wasm) sitenin kendi dosyaları olarak sunulur; hiçbir dış adrese bağlanılmaz.
 * Hepsi sadece fotoğraf yüklenirken iner.
 * Not: paket Google'a kullanım istatistiği (cihaz türü, işlem süreleri; fotoğraf değil) göndermeye çalışır;
 * vercel.json'daki güvenlik başlığı (connect-src) bu isteği engeller, paket hatayı sessizce yutar.
 */
import type { ImageSegmenter } from '@mediapipe/tasks-vision'
// Motor dosyaları paketten derlemeye kopyalanır (Vite ?url)
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'

const MODEL = `${import.meta.env.BASE_URL}models/selfie_segmenter.tflite`

let segmenter: Promise<ImageSegmenter> | null = null
const load = () => {
  segmenter ??= (async () => {
    const { ImageSegmenter } = await import('@mediapipe/tasks-vision')
    const fileset = { wasmLoaderPath, wasmBinaryPath }
    const make = (delegate: 'GPU' | 'CPU') =>
      ImageSegmenter.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL, delegate },
        runningMode: 'IMAGE',
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      })
    try {
      return await make('GPU')
    } catch {
      return await make('CPU')
    }
  })().catch((err) => {
    segmenter = null
    throw err
  })
  return segmenter
}

const loadImage = (blob: Blob) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(blob)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Resim açılamadı.'))
    }
    img.src = url
  })

/** Kırpılmış fotoğraftan arka planı silinmiş PNG üretir (en fazla maxWidth genişlikte) */
export async function removeBackground(blob: Blob, maxWidth = 420): Promise<Blob> {
  const [seg, img] = await Promise.all([load(), loadImage(blob)])
  const scale = Math.min(1, maxWidth / img.naturalWidth)
  const w = Math.round(img.naturalWidth * scale), h = Math.round(img.naturalHeight * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Resim işlenemedi.')
  ctx.drawImage(img, 0, 0, w, h)

  const result = seg.segment(canvas)
  const mask = result.confidenceMasks?.[0]
  if (!mask) throw new Error('Kişi bulunamadı.')
  // Kopyası alınır: sonuç kapatılınca maskenin belleği serbest kalır
  const conf = Float32Array.from(mask.getAsFloat32Array())
  const mw = mask.width, mh = mask.height
  result.close()

  // Maske kişiyi mi arka planı mı gösteriyor? Vesikalıkta orta kişidir, kenarlar arka plan.
  const at = (x: number, y: number) => conf[Math.min(mh - 1, Math.floor(y * mh)) * mw + Math.min(mw - 1, Math.floor(x * mw))]!
  let center = 0, edge = 0
  for (let i = 0; i < 20; i++) {
    const t = i / 19
    center += at(0.4 + 0.2 * t, 0.45)
    edge += at(0.02, t * 0.6) + at(0.98, t * 0.6)
  }
  const invert = center / 20 < edge / 40
  let person = 0

  const data = ctx.getImageData(0, 0, w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let c = at(x / w, y / h)
      if (invert) c = 1 - c
      // Yumuşak kenar: 0.35 altı tamamen şeffaf, 0.65 üstü tamamen opak
      const a = Math.max(0, Math.min(1, (c - 0.35) / 0.3))
      person += a
      data.data[(y * w + x) * 4 + 3] = Math.round(a * 255)
    }
  }
  if (person / (w * h) < 0.05) throw new Error('Fotoğrafta kişi bulunamadı. Yüzünün ve omuzlarının göründüğü bir fotoğraf dene.')
  ctx.putImageData(data, 0, 0)

  const out = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'))
  if (!out) throw new Error('Resim işlenemedi.')
  return out
}
