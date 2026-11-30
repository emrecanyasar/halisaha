import type { Attributes, MvpVote, Position } from '../types'

/**
 * Sunucudan gelen toplu değerler. Veritabanı modunda oyların kendisi tarayıcıya hiç gelmez
 * (herkes sadece kendi oyunu görür); ratingler, oylama durumu ve kart girdileri buradan okunur.
 */
export interface ServerAggregates {
  /** Bitmiş maçların oylama durumu */
  matchStats: Record<string, { total: number; done: number; iVoted: boolean; revealed: boolean }>
  /** Maç başına oyunu tamamlayanlar (sadece kim; puanlar gelmez) */
  voters: Record<string, string[]>
  /** Sonuçları açılmış maçlarda oyuncu başına rating */
  ratings: Record<string, { playerId: string; rating: number; votes: number }[]>
  /** Oyuncu başına, sonuçları açılmış maçlardaki özellik ortalamaları (1-10) */
  averages: Record<string, { matchId: string; date: string; time: string; votes: number; attrs: Attributes }[]>
  /** Oyuncu başına ilk değerlendirme özeti; attrs sadece yeterli değerlendirme varsa dolu */
  base: Record<string, { count: number; required: number; attrs: Attributes | null }>
  /** Aynıları, oy verenin puanlama alışkanlığı düzeltilerek (normalize). Karşılaştırma için. */
  averagesNorm: Record<string, { matchId: string; date: string; time: string; votes: number; attrs: Attributes }[]>
  baseNorm: Record<string, { count: number; required: number; attrs: Attributes | null }>
  /** Min-max normalizasyonuyla (kişinin en düşüğü 0, en yükseği 1) */
  averagesMm: Record<string, { matchId: string; date: string; time: string; votes: number; attrs: Attributes }[]>
  baseMm: Record<string, { count: number; required: number; attrs: Attributes | null }>
  /** Sonuçları açılmış maçlarda oyuncu başına "maçın oyuncusu" oyu sayısı */
  mvp: Record<string, { playerId: string; votes: number }[]>
}

/** Normalizasyon yöntemi: z = z-skor (N), mm = min-max (M) */
export type NormMode = 'z' | 'mm'

let current: ServerAggregates | null = null
let positions = new Map<string, Position>()

/** Oyuncu mevkileri: maç puanı mevkiye göre ağırlıklı hesaplandığı için gerekir */
export const setPlayerPositions = (m: Map<string, Position>) => {
  positions = m
}
export const positionOf = (playerId: string) => positions.get(playerId)

/** Tarayıcı (demo) modunda MVP oyları; veritabanı modunda null (sayılar ServerAggregates.mvp'den gelir) */
let localMvp: MvpVote[] | null = null
export const setLocalMvpVotes = (v: MvpVote[] | null) => {
  localMvp = v
}
/** Maçta oyuncu başına MVP oyu sayısı (sonuçlar açılmış olmalı; çağıran kontrol eder) */
export const mvpCounts = (matchId: string): Map<string, number> => {
  const out = new Map<string, number>()
  if (current) for (const r of current.mvp[matchId] ?? []) out.set(r.playerId, r.votes)
  else for (const v of localMvp ?? []) if (v.matchId === matchId) out.set(v.playerId, (out.get(v.playerId) ?? 0) + 1)
  return out
}

/** StoreProvider her çizimde günceller; istatistik fonksiyonları buradan okur. */
export const setServerAggregates = (s: ServerAggregates | null) => {
  current = s
}
export const serverAggregates = () => current
