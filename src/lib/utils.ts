/** Benzersiz kimlik. Veritabanına giden kayıtlar için UUID olmalı. */
export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

export const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)

export const round1 = (n: number) => Math.round(n * 10) / 10

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toLocaleUpperCase('tr'))
    .join('')

export const todayISO = () => {
  const d = new Date()
  return toISODate(d)
}

export const toISODate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export const parseDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y!, m! - 1, d!)
}

export const formatDayHeader = (iso: string) => {
  const d = parseDate(iso)
  const today = parseDate(todayISO())
  const diff = Math.round((d.getTime() - today.getTime()) / 86400000)
  const base = d.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' })
  if (diff === 0) return `Bugün · ${base}`
  if (diff === 1) return `Yarın · ${base}`
  if (diff === -1) return `Dün · ${base}`
  return base
}

export const formatShortDate = (iso: string) =>
  parseDate(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })

/** Sofascore benzeri rating renk skalası */
/** Kalan süre: "2 gün 3 sa", "5 sa 20 dk", "12 dk" (dolduysa null) */
export const timeLeft = (iso: string, now = Date.now()): string | null => {
  const ms = Date.parse(iso) - now
  if (ms <= 0) return null
  const min = Math.ceil(ms / 60_000)
  const d = Math.floor(min / 1440)
  const h = Math.floor((min % 1440) / 60)
  const m = min % 60
  if (d > 0) return `${d} gün${h ? ` ${h} sa` : ''}`
  if (h > 0) return `${h} sa${m ? ` ${m} dk` : ''}`
  return `${m} dk`
}

/** "Pzt 21:30" gibi kısa tarih-saat */
export const formatDeadline = (iso: string) =>
  new Date(iso).toLocaleString('tr-TR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export const ratingColor = (r: number) => {
  if (r >= 9) return '#374df5'
  if (r >= 8) return '#00adc4'
  if (r >= 7) return '#00c424'
  if (r >= 6.5) return '#d9af00'
  if (r >= 6) return '#ed7e07'
  return '#dc0c00'
}

/** 0-99 özellik puanı için renk */
export const attrColor = (v: number) => ratingColor(v / 10)

/** Genel rating gösterimi: 7.24 → "7.2" */
/** Genel güç (kimlik puanı): içeride 0-10, ekranda 100 üzerinden tam sayı ("74") */
export const fmtGeneral = (r: number) => String(Math.round(r * 10))

/** Genel güç değişimi, 100 üzerinden tek ondalıkla ("+0.8") */
export const fmtGeneralDelta = (d: number) => (Math.abs(d) < 0.005 ? '0' : `${d > 0 ? '+' : '−'}${Math.abs(d * 10).toFixed(1)}`)

/** Maç puanı (maçta alınan rating): 10 üzerinden iki ondalıkla ("7.43") */
export const fmtMatch = (r: number) => r.toFixed(2)

/** Basit deterministik rastgele sayı üreteci (örnek veri için) */
export const seededRandom = (seed: number) => {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}
