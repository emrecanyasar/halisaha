import type { CSSProperties, ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import MatchFeed from './MatchFeed'
import { Icon } from '../ui'
import BrandMark from '../BrandMark'

/**
 * Giriş yapmamış ziyaretçinin ana sayfası: koyu, büyük başlıklı, sade.
 * Fotoğrafın üstünde "Sahada ne lazımsa" ve üç ana iş (grubunu kur, kayıtsız kadro kur, rakip bul). Altında açık maçlar.
 */

export const PHOTO = `${import.meta.env.BASE_URL}hero-web.jpg`
const wrap = 'mx-auto w-full max-w-6xl px-5 lg:px-6'

/** Ziyaretçiye gösterilen üç ana iş */
const FEATURES = [
  { t1: 'GRUBUNU', t2: 'KUR', label: 'Maç · Rating · İstatistik', text: 'Maçları kaydet, herkes gizlice oy versin; ratingler, maçın oyuncusu ve kartlar kendiliğinden çıksın.', cta: 'Grup kur', to: '/kayit' },
  { t1: 'KADRO', t2: 'KUR', label: 'Kayıt gerekmez', text: "Oyuncuları diz, dengeli iki takım çıkar, görseli WhatsApp'tan paylaş.", cta: 'Hemen dene', to: '/kadro' },
  { t1: 'RAKİP', t2: 'BUL', label: 'İlan aç · Maç ayarla', text: 'Rakip arayan takımların ilanlarına bak ya da kendi ilanını ver.', cta: 'İlanlara bak', to: '/rakip' },
]

/** Yeşil noktalı küçük bölüm etiketi */
const Tag = ({ children }: { children: ReactNode }) => (
  <span className="tag-pill">
    <span className="h-1.5 w-1.5 rounded-full bg-brand" />
    {children}
  </span>
)

export default function Landing() {
  const { pathname } = useLocation()
  return (
    <div className="overflow-x-clip">
      {/* ---------- Giriş: fotoğraf üstünde üç iş (tasarım T3, giriş başlığı yok) ---------- */}
      <section
        className="on-media relative flex min-h-[calc(100svh-56px)] flex-col bg-cover text-white lg:min-h-[820px]"
        style={{
          backgroundImage: `linear-gradient(180deg, rgba(0,0,0,.55) 0%, rgba(0,0,0,.1) 30%, rgba(0,0,0,.35) 55%, rgba(0,0,0,.9) 100%), url(${PHOTO})`,
          backgroundPosition: 'center 60%',
        }}
      >
        <div className={`${wrap} pt-10 lg:pt-16`}>
          <h1 className="font-display text-[clamp(44px,10vw,88px)]">
            <span className="bg-brand px-[0.12em] text-black">SAHADA</span>
            <br />
            NE LAZIMSA.
          </h1>
        </div>
        <div className="mt-auto grid pt-16 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <Link
              key={f.to}
              to={f.to}
              className={`group flex flex-col px-5 py-7 transition hover:bg-white/10 lg:px-10 lg:pb-9 lg:pt-8 ${i ? 'border-t border-white/20 lg:border-l lg:border-t-0' : ''} ${i === 1 ? 'bg-brand/20' : ''}`}
            >
              <span className="text-xs font-extrabold tracking-[0.16em] text-white/55">0{i + 1}</span>
              <span className="mt-3 font-display text-[clamp(38px,8vw,52px)]">
                {f.t1}
                <br />
                {f.t2}
              </span>
              <span className="mt-4 text-[11px] font-bold uppercase tracking-[0.18em] text-brand">{f.label}</span>
              <span className="mt-2 max-w-sm text-sm leading-relaxed text-white/75">{f.text}</span>
              <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] group-hover:text-brand">
                {f.cta} <Icon name="arrow" size={14} />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* ---------- Açık maçlar ---------- */}
      <section className="border-t border-white/10 py-20 lg:py-24">
        <div className={wrap}>
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
            <div>
              <Tag>Açık gruplar</Tag>
              <h2 className="mt-5 font-display text-[clamp(36px,8vw,76px)]">
                <span className="text-brand">FİKSTÜR</span> ve SONUÇLAR
              </h2>
            </div>
            <p className="max-w-xs text-sm leading-relaxed text-white/60">Herkese açık grupların yaklaşan maçları ve sonuçları. Bir maça dokun, kadroyu ve ratingleri gör.</p>
          </div>
          <div className="mt-10">
            <MatchFeed landing />
          </div>
        </div>
      </section>

      {/* ---------- Kapanış çağrısı ---------- */}
      <section
        className="relative grid min-h-[520px] place-items-center overflow-hidden bg-cover px-5 py-16"
        style={{ backgroundImage: `linear-gradient(180deg, var(--color-bg) 0%, rgba(0,0,0,.35) 30%, rgba(0,0,0,.55) 100%), url(${PHOTO})`, backgroundPosition: 'center 85%' }}
      >
        {/* Dev filigran yazı */}
        <div aria-hidden className="on-media pointer-events-none absolute inset-x-0 bottom-[-0.12em] select-none text-center font-display text-[19vw] leading-none text-white/15">
          HALISAHA
        </div>
        <div className="relative w-full max-w-md bg-bg px-6 py-10 text-center sm:px-10">
          <h2 className="font-display text-[clamp(34px,8vw,52px)]">
            MAÇA
            <br />
            <span className="text-brand">HAZIR</span> MISIN?
          </h2>
          <p className="mt-4 text-sm text-white/60">Hesap aç, grubunu kur, arkadaşlarını davet et. Hepsi ücretsiz.</p>
          <Link to="/kayit" className="btn-hero mt-7 w-full bg-brand text-black hover:brightness-110">Ücretsiz başla</Link>
          <p className="mt-4 text-xs text-white/50">
            Hesabın var mı?{' '}
            <Link to="/giris" state={{ from: pathname }} className="font-semibold text-white hover:text-brand">
              Giriş yap
            </Link>
          </p>
        </div>
      </section>

      <Footer />
    </div>
  )
}

/** Kadro kartı için fotoğraf yerine çizilmiş saha: şeritli çim, çizgiler */
export const PITCH: CSSProperties = {
  backgroundImage: [
    'linear-gradient(180deg, rgba(0,0,0,.05), rgba(0,0,0,.6))',
    'radial-gradient(circle at 50% 50%, transparent 0 46px, rgba(255,255,255,.55) 46px 48px, transparent 48px)',
    'linear-gradient(90deg, transparent calc(50% - 1px), rgba(255,255,255,.55) calc(50% - 1px) calc(50% + 1px), transparent calc(50% + 1px))',
    'repeating-linear-gradient(90deg, #15803d 0 40px, #16a34a 40px 80px)',
  ].join(', '),
}

/** Kadro kartının üstündeki oyuncu noktaları (iki takım, 5'er kişi) */
export const DOTS: [number, number, string][] = [
  [14, 50, '#ef4444'], [30, 26, '#ef4444'], [30, 74, '#ef4444'], [42, 40, '#ef4444'], [42, 60, '#ef4444'],
  [86, 50, '#f8fafc'], [70, 26, '#f8fafc'], [70, 74, '#f8fafc'], [58, 40, '#f8fafc'], [58, 60, '#f8fafc'],
]

function Footer() {
  return (
    <footer className="on-media border-t border-white/10 text-white bg-[linear-gradient(180deg,#000_40%,#052e16_100%)]">
      <div className={`${wrap} grid gap-10 py-14 lg:grid-cols-[1fr_auto]`}>
        <div className="max-w-xs">
          <div className="flex items-center gap-2.5 text-lg font-extrabold">
            <BrandMark height={26} />
            Halı<span className="-ml-2.5 text-brand">saha</span>
          </div>
          <p className="mt-3 text-sm text-white/55">Halı saha ekipleri için maç, kadro, rating ve rakip bulma. Ücretsiz.</p>
        </div>
        <nav className="grid grid-cols-2 gap-x-10 gap-y-3 text-xs font-semibold uppercase tracking-[0.12em] text-white/60 sm:flex sm:gap-8">
          <Link to="/kadro" className="hover:text-brand">Kadro kur</Link>
          <Link to="/rakip" className="hover:text-brand">Rakip bul</Link>
          <Link to="/rating-nasil" className="hover:text-brand">Rating nasıl?</Link>
          <Link to="/kayit" className="hover:text-brand">Kayıt ol</Link>
        </nav>
      </div>
      <div className={`${wrap} border-t border-white/10 py-5 text-[11px] text-white/40`}>© {new Date().getFullYear()} Halısaha</div>
    </footer>
  )
}
