import type { ReactNode } from 'react'
import { PageHeader } from '../components/ui'
import { ATTR_LABELS, ATTR_ORDER, ATTR_WEIGHTS, GK_ATTR_LABELS, POSITIONS, POSITION_LABELS } from '../lib/constants'
import { GENERAL_START, GENERAL_WEIGHT, nextGeneral } from '../lib/rating'
import { BONUS, attackBonus, bonusTotal, lowScoreMultiplier } from '../lib/bonus'
import type { Position } from '../types'

const f2 = (x: number) => (x === 0 ? '0' : '+' + x.toFixed(2).replace('.', ','))
const f1 = (x: number) => x.toFixed(1).replace('.', ',')
const pct = (x: number) => (x === 0 ? '–' : `%${Math.round(x * 100)}`)

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="section-title !mb-0 !px-0">{title}</h2>
      {children}
    </section>
  )
}

function Table({ head, rows, firstLeft = true }: { head: ReactNode[]; rows: ReactNode[][]; firstLeft?: boolean }) {
  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-max text-sm tabular-nums">
        <thead>
          <tr className="bg-surface-2 text-xs text-muted">
            {head.map((h, i) => (
              <th key={i} className={`px-3 py-2 font-semibold ${i === 0 && firstLeft ? 'text-left' : 'text-center'}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j} className={`px-3 py-2 ${j === 0 && firstLeft ? 'text-left font-medium' : 'text-center'}`}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const Note = ({ children }: { children: ReactNode }) => <p className="text-xs leading-relaxed text-muted">{children}</p>

/** Herkese açık bilgi sayfası: genel rating ve maç puanı nasıl hesaplanıyor (genel kurallar, kişiye özel değil) */
export default function RatingInfoPage() {
  const fieldPositions: Position[] = ['ATK', 'OS', 'SAV']
  const totals = Array.from({ length: BONUS.lowScoreBelow }, (_, i) => i + 1)
  const examples: [string, Position, number, number, number, number][] = [
    ['1–0, golü atan forvet', 'ATK', 1, 0, 1, 0],
    ['1–0, kazanan kaleci', 'KL', 1, 0, 0, 0],
    ['1–0, kazanan defans', 'SAV', 1, 0, 0, 0],
    ['2–1, golü atan orta saha', 'OS', 2, 1, 1, 0],
    ['3–2, 2 gol atan forvet', 'ATK', 3, 2, 2, 0],
    ['3–2, asist yapan defans', 'SAV', 3, 2, 0, 1],
    ['10–4, 4 gol atan forvet', 'ATK', 10, 4, 4, 0],
    ['12–3, kazanan kaleci', 'KL', 12, 3, 0, 0],
    ['11–7, kazanan defans', 'SAV', 11, 7, 0, 0],
    ['7–11, 2 gol atan forvet (yenilgi)', 'ATK', 7, 11, 2, 0],
  ]

  return (
    <div className="lg:max-w-3xl">
      <PageHeader title="Rating nasıl belirleniyor?" />
      <div className="space-y-6 px-4 pb-6 lg:px-0">
        <p className="text-sm leading-relaxed text-muted">
          Sitede iki puan var: <b className="text-ink">genel rating</b> (oyuncunun seviyesi, kartta görünen) ve <b className="text-ink">maç puanı</b> (bir maçtaki performansı, 1–10). Oylar her zaman kapalıdır; kimin kime kaç verdiği hiçbir yerde görünmez. Aşağıdaki kurallar herkes için aynıdır.
        </p>

        <Section title="1 · Genel rating">
          <Table
            head={['Adım', 'Kural']}
            rows={[
              ['Başlangıç', `Gruba giren herkes ${f1(GENERAL_START)} ile başlar.`],
              ['Her maçtan sonra', `Yeni rating = eski + %${Math.round(GENERAL_WEIGHT * 100)} × (maç puanı − eski). Örnek: ${f1(GENERAL_START)} olan biri 8,2 alırsa ${nextGeneral(GENERAL_START, 8.2).toFixed(2).replace('.', ',')}, 6,2 alırsa ${nextGeneral(GENERAL_START, 6.2).toFixed(2).replace('.', ',')} olur.`],
              ['Maç puanı', 'Maç sayfasında görünen maç puanı: min-max düzeltilmiş oylar + bonuslar + maçın oyuncusu bonusu (aşağıda).'],
              ['Oynamayan', 'Maçta oynamayanın ratingi değişmez.'],
            ]}
          />
          <Note>Min-max düzeltmesi: her oy verenin o maçta verdiği en düşük puan 0, en yüksek puan 1 sayılıp ortak ölçeğe çevrilir. Böylece hep yüksek ya da hep düşük puan veren birinin etkisi dengelenir. Kartın altındaki özellik çubukları maç oylarının ortalamasıdır, genel ratingi değiştirmez.</Note>
        </Section>

        <Section title="2 · Mevkiye göre özellik ağırlıkları">
          <Table
            head={['Mevki', ...ATTR_ORDER.map((k) => ATTR_LABELS[k].long)]}
            rows={fieldPositions.map((p) => [POSITION_LABELS[p], ...ATTR_ORDER.map((k) => pct(ATTR_WEIGHTS[p][k]))])}
          />
          <Table
            head={['Kaleci', ...(['fizik', 'teknik', 'pas', 'hucum', 'savunma'] as const).map((k) => GK_ATTR_LABELS[k].long)]}
            rows={[['Ağırlık', ...(['fizik', 'teknik', 'pas', 'hucum', 'savunma'] as const).map((k) => pct(ATTR_WEIGHTS.KL[k]))]]}
          />
          <Note>Ağırlıklar FIFA kartlarındaki mevki formüllerinden uyarlandı. Hız en fazla %10 etkiler; kalecide hız yoktur. Maç puanı bu ağırlıklarla hesaplanır.</Note>
        </Section>

        <Section title="3 · Maç puanı">
          <Table
            head={['Bileşen', 'Nasıl hesaplanır']}
            rows={[
              ['Oylar', 'Maçta oynayan diğer oyuncuların verdiği puanlar önce her oy verenin kendi en düşük ve en yüksek puanına göre ortak ölçeğe çevrilir (min-max), sonra mevki ağırlıklarıyla ortalanır.'],
              ['Bonus', `Onaylanmış gol ve asistler ile kaleci ve defans için gol yememe (aşağıda). Bir maçta en fazla ${f2(BONUS.total)}.`],
              ['Maçın oyuncusu', `Oylamanın sonunda herkes maçın oyuncusunu seçer (kendisi hariç). En çok oyu alan ${f2(BONUS.mvp)} ekstra alır; eşitlikte maç puanı yüksek olan seçilir.`],
              ['Toplam', 'Oylar + bonus + maçın oyuncusu bonusu. Maç puanı en fazla 10.'],
            ]}
          />
          <Note>Maçın oyuncusu ve oyuncunun ortalama maç puanı bonuslu puandan hesaplanır. Gol ve asistler yönetici onaylayana kadar sayılmaz.</Note>
        </Section>

        <Section title="4 · Gol ve asist bonusu">
          <Table
            head={['Mevki', '1 gol', '1 asist']}
            rows={POSITIONS.map((p) => [POSITION_LABELS[p], f2(BONUS.goal[p]), f2(BONUS.assist)])}
          />
          <Note>
            Toplam {BONUS.lowScoreBelow} ve üstü gollü maçlarda geçerli. Bir maçta gol ve asistten gelen bonus en fazla {f2(BONUS.attackCap)}.
          </Note>
        </Section>

        <Section title={`5 · Az gollü maç (toplam gol ${BONUS.lowScoreBelow}'den az)`}>
          <Table
            head={['Toplam gol', 'Çarpan', ...POSITIONS.map((p) => `${POSITION_LABELS[p]} 1 gol`), '1 asist']}
            rows={totals.map((t) => [
              `${t === BONUS.lowScoreBelow ? `${t}+` : t} (örn. ${Math.ceil(t / 2)}–${Math.floor(t / 2)})`,
              `×${f1(lowScoreMultiplier(t))}`,
              ...POSITIONS.map((p) => f2(attackBonus(p, 1, 0, t))),
              f2(attackBonus('ATK', 0, 1, t)),
            ])}
          />
          <Note>Az gollü maçta her gol daha değerlidir. Çarpan 1–0'da ×{BONUS.lowScorePeak}, toplam gol arttıkça eşit adımlarla azalır ve {BONUS.lowScoreBelow} golde ×1 olur. Gol/asist üst sınırı da aynı oranda artar.</Note>
        </Section>

        <Section title="6 · Gol yememe bonusu (kaleci ve defans)">
          <Table
            head={['Takımın yediği gol', 'Kaleci', 'Defans', 'Orta saha / Atak']}
            rows={[
              ...BONUS.cleanSheet.map((v, i) => [`${i} gol`, f2(v * BONUS.defenseShare.KL), f2(v * BONUS.defenseShare.SAV), '0']),
              ...BONUS.dominance.map((d) => [
                `Kazandı, yediği ≤ attığının ${d.ratio === 0.25 ? '¼' : '½'}'si`,
                f2(d.value * BONUS.defenseShare.KL),
                f2(d.value * BONUS.defenseShare.SAV),
                '0',
              ]),
            ]}
          />
          <Note>Halısahada gol yememek nadir olduğu için 3 gole kadar kademeli bonus var. Çok gollü maçta kazanan takımın savunması da rakibe attığının çeyreği (örn. 12–3) ya da yarısı (örn. 9–4) kadar gol yediyse küçük bir bonus alır. İkisinden büyük olanı geçerlidir.</Note>
        </Section>

        <Section title="7 · Örnekler">
          <Table
            head={['Durum', 'Bonus', 'Oy ort. 7,0 ise']}
            rows={examples.map(([label, p, gf, ga, g, a]) => {
              const b = bonusTotal(p, gf, ga, g, a)
              return [label, f2(b), f1(Math.min(10, 7 + b))]
            })}
          />
        </Section>
      </div>
    </div>
  )
}
