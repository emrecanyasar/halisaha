import { ATTR_KEYS, type Attributes } from '../types'
import { ATTR_WEIGHTS } from './constants'
import type { Position } from '../types'

/**
 * Rating sistemi
 * 1. Genel rating: gruba giren herkes GENERAL_START ile başlar (ilk değerlendirme oylaması yok).
 * 2. Maç puanı: maçtan sonra oyuncular birbirinin özelliklerini kapalı oylar; mevkiye göre ağırlıklı
 *    ortalama + bonuslar (bkz. bonus.ts). Genel ratingde min-max normalize (M) maç puanı kullanılır.
 * 3. Her maçtan sonra: yeni = eski + GENERAL_WEIGHT × (maç puanı − eski). Maçta oynamayanın ratingi değişmez.
 */
export const GENERAL_START = 7.2
export const GENERAL_WEIGHT = 0.2

/** Genel ratingi bir maçın puanıyla günceller */
export const nextGeneral = (current: number, matchRating: number) => current + GENERAL_WEIGHT * (matchRating - current)

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)

/**
 * Özelliklerin mevkiye göre ağırlıklı ortalaması. Oyda (1-10) maç puanı, kartta (0-99) özellik ortalaması.
 * Mevki bilinmiyorsa düz ortalama.
 */
export const voteScore = (attrs: Attributes, position?: Position) =>
  position ? ATTR_KEYS.reduce((s, k) => s + attrs[k] * ATTR_WEIGHTS[position][k], 0) : mean(ATTR_KEYS.map((k) => attrs[k]))

export const overallOf = (attrs: Attributes, position?: Position) => Math.round(voteScore(attrs, position))
