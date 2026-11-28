import type { AttrKey, Position } from '../types'

export interface AttrLabel {
  short: string
  long: string
  /** Oylamada adın yanında görünen kısa açıklama */
  hint: string
}

/** Saha oyuncularının 6 özelliği (FIFA kartındaki ana başlıklar) */
export const ATTR_LABELS: Record<AttrKey, AttrLabel> = {
  hiz: { short: 'HIZ', long: 'Hız', hint: 'Sprint, ilk adım, çabukluk' },
  hucum: { short: 'ŞUT', long: 'Şut', hint: 'Bitiricilik, şut gücü, gol pozisyonuna girme' },
  pas: { short: 'PAS', long: 'Pas', hint: 'Kısa ve uzun pas, oyun görüşü' },
  teknik: { short: 'DRİ', long: 'Dribling', hint: 'Top kontrolü, adam eksiltme' },
  savunma: { short: 'DEF', long: 'Defans', hint: 'İkili mücadele, top kapma, markaj' },
  fizik: { short: 'FİZ', long: 'Fizik', hint: 'Güç, kondisyon, mücadele' },
}

/**
 * Kalecinin 5 özelliği (FIFA kartlarındaki gibi). Veride aynı 5 alanda tutulur,
 * sadece anlamları farklıdır.
 */
export const GK_ATTR_LABELS: Record<AttrKey, AttrLabel> = {
  hucum: { short: 'REF', long: 'Refleks', hint: 'Yakın mesafe şutlara tepki' },
  teknik: { short: 'ELL', long: 'Elle kontrol', hint: 'Topu tutma, sektirmeme' },
  pas: { short: 'VUR', long: 'Vuruş / Oyun başlatma', hint: 'Degaj, ayakla ve elle pas' },
  savunma: { short: 'POZ', long: 'Pozisyon alma', hint: 'Kalede yer tutma, açı kapatma' },
  fizik: { short: 'UÇM', long: 'Uçma / Çıkış', hint: 'Plonjon, birebirde çıkış' },
  // Kalecide hız sorulmaz ve kartta görünmez (ağırlığı 0)
  hiz: { short: 'HIZ', long: 'Hız', hint: 'Çabukluk' },
}

/**
 * Kartta, oylamada ve grafiklerde özelliklerin gösterim sırası (FIFA kartı gibi).
 * Saha oyuncusu: HIZ, ŞUT, PAS, DRİ, DEF, FİZ. Kaleci: UÇM, ELL, VUR, REF, POZ (hız yok).
 * Not: veri ve kadro linkleri ATTR_KEYS sırasını kullanır; bu sadece gösterim.
 */
export const ATTR_ORDER: readonly AttrKey[] = ['hiz', 'hucum', 'pas', 'teknik', 'savunma', 'fizik']
const GK_ORDER: readonly AttrKey[] = ['fizik', 'teknik', 'pas', 'hucum', 'savunma']

/** Mevkide oylanan ve kartta görünen özellikler, gösterim sırasıyla: kalecide 5, saha oyuncularında 6 */
export const attrKeysFor = (position?: Position): readonly AttrKey[] => (position === 'KL' ? GK_ORDER : ATTR_ORDER)

export const attrLabels = (position?: Position) => (position === 'KL' ? GK_ATTR_LABELS : ATTR_LABELS)

/**
 * Genel puanda (ve maç puanında) özelliklerin mevkiye göre ağırlığı; her satırın toplamı 1.
 * FIFA'ya sadık: FIFA 18'in mevki formüllerindeki alt özellikler bizim 6 özelliğe gruplandı
 * ("tepki" çıkarılıp yeniden ölçeklendi; kalecide refleksin içine katıldı) ve halısaha mevkilerine
 * harmanlandı: Atak = %50 santrfor + %25 forvet + %25 kanat, Orta saha = defansif / merkez /
 * ofansif orta saha eşit, Defans = %70 stoper + %30 bek. Hız en fazla %10.
 * Kaynak: fifauteam.com, FIFA 18 Player Ratings Guide.
 */
export const ATTR_WEIGHTS: Record<Position, Record<AttrKey, number>> = {
  ATK: { hucum: 0.45, teknik: 0.26, pas: 0.14, savunma: 0, fizik: 0.05, hiz: 0.1 },
  OS: { hucum: 0.12, teknik: 0.22, pas: 0.38, savunma: 0.18, fizik: 0.07, hiz: 0.03 },
  SAV: { hucum: 0, teknik: 0.05, pas: 0.09, savunma: 0.63, fizik: 0.18, hiz: 0.05 },
  KL: { hucum: 0.32, teknik: 0.21, pas: 0.05, savunma: 0.21, fizik: 0.21, hiz: 0 },
}

/** Mevki için en önemli iki özellik (oylamada "önemli" etiketi) */
export const keyAttrs = (position: Position): AttrKey[] =>
  (Object.entries(ATTR_WEIGHTS[position]) as [AttrKey, number][])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([k]) => k)

export const POSITION_LABELS: Record<Position, string> = {
  KL: 'Kaleci',
  SAV: 'Savunma',
  OS: 'Orta saha',
  ATK: 'Atak',
}

export const POSITIONS: Position[] = ['KL', 'SAV', 'OS', 'ATK']

/** "Orta saha · yan: Atak" */
export const positionText = (p: { position: Position; position2?: Position }) =>
  POSITION_LABELS[p.position] + (p.position2 && p.position2 !== p.position ? ` · yan: ${POSITION_LABELS[p.position2]}` : '')

/** Her kişi sayısı için seçilebilir dizilişler (kaleci dahil). İlki varsayılan. */
export const FORMATIONS: Record<number, number[][]> = {
  5: [[1, 2, 2], [1, 2, 1, 1], [1, 1, 2, 1]],
  6: [[1, 2, 2, 1], [1, 3, 2], [1, 2, 3]],
  7: [[1, 3, 2, 1], [1, 2, 3, 1], [1, 3, 3]],
  8: [[1, 3, 3, 1], [1, 3, 2, 2], [1, 4, 2, 1]],
  9: [[1, 3, 3, 2], [1, 4, 3, 1], [1, 3, 4, 1]],
  10: [[1, 4, 3, 2], [1, 3, 4, 2], [1, 4, 4, 1]],
  11: [[1, 4, 4, 2], [1, 4, 3, 3], [1, 3, 5, 2]],
}

export const PLAYERS_PER_SIDE_OPTIONS = [5, 6, 7, 8, 9, 10, 11]

export const TEAM_COLORS = ['#e11d48', '#2563eb', '#16a34a', '#f59e0b', '#7c3aed', '#0891b2', '#f8fafc', '#111827']

export const formationLabel = (f: number[]) => f.slice(1).join('-')
