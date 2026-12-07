import type { CSSProperties, ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import MatchFeed from './MatchFeed'
import { Icon } from '../ui'

/**
 * Giriş yapmamış ziyaretçinin ana sayfası: koyu, büyük başlıklı, sade.
 * Üç ana iş öne çıkar: grubunu kur, kayıtsız kadro kur, rakip bul. Altında açık maçlar.
 */

export const PHOTO = `${import.meta.env.BASE_URL}hero-web.jpg`
const wrap = 'mx-auto w-full max-w-6xl px-5 lg:px-6'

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
      {/* ---------- Giriş ---------- */}
      <section className="pt-12 lg:pt-20">
        <div className={`${wrap} relative z-10 grid gap-8 lg:grid-cols-[1fr_300px] lg:items-end`}>
          {/* Masaüstünde iki satır; telefonda kelimeler kendiliğinden alt satıra iner */}
          <h1 className="font-display text-[clamp(44px,13vw,80px)] text-white">
            <span className="block">SAHAYA ÇIK.</span>
            <span className="block">
              GERİSİ <span className="text-brand">BİZDE.</span>
            </span>
          </h1>
          <div className="pb-2 lg:pb-3">
            <p className="text-sm leading-relaxed text-white/70">
              Grubunu kur, maçlarını kaydet; ratingler ve istatistikler kendiliğinden çıksın. Kadro kurmak için kayıt bile gerekmez.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link to="/kayit" className="btn-hero bg-brand text-black hover:brightness-110">Ücretsiz başla</Link>
              <Link to="/kadro" className="btn-hero text-white hover:text-brand">
                Kadro kur <Icon name="arrow" size={14} />
              </Link>
            </div>
          </div>
        </div>
        {/* Fotoğraf başlığın son satırının altına girer */}
        <div
          className="-mt-6 aspect-[4/3] w-full bg-cover sm:aspect-[16/7] lg:-mt-10 lg:aspect-[21/8]"
          style={{
            backgroundImage: `linear-gradient(180deg, var(--color-bg) 0%, rgba(0,0,0,.25) 22%, rgba(0,0,0,0) 45%, rgba(0,0,0,.6) 100%), url(${PHOTO})`,
            backgroundPosition: 'center 60%',
          }}
        />
      </section>

      {/* ---------- Üç iş ---------- */}
      <section className={`${wrap} py-20 lg:py-28`}>
        <div className="flex flex-col items-center text-center">
          <Tag>Neler yapabilirsin</Tag>
          <h2 className="mt-5 font-display text-[clamp(40px,9vw,88px)]">
            <span className="bg-brand px-[0.12em] text-black">SAHADA</span>
            <br />
            NE LAZIMSA.
          </h2>
        </div>
        <div className="-mx-5 mt-12 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-2 lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0">
          <Feature
            title={<>GRUBUNU<br />KUR</>}
            label="Maç · Rating · İstatistik"
            text="Maçları kaydet, herkes gizlice oy versin; ratingler, maçın oyuncusu ve kartlar kendiliğinden çıksın."
            cta="Grup kur"
            to="/kayit"
            bg={{ backgroundImage: `linear-gradient(180deg, rgba(0,0,0,.15), rgba(0,0,0,.65)), url(${PHOTO})`, backgroundPosition: '12% 55%', backgroundSize: '260%' }}
          />
          <Feature
            title={<>KADRO<br />KUR</>}
            label="Kayıt gerekmez"
            text="Oyuncuları diz, dengeli iki takım çıkar, görseli WhatsApp'tan paylaş."
            cta="Hemen dene"
            to="/kadro"
            bg={PITCH}
            pitch
          />
          <Feature
            title={<>RAKİP<br />BUL</>}
            label="İlan aç · Maç ayarla"
            text="Rakip arayan takımların ilanlarına bak ya da kendi ilanını ver."
            cta="İlanlara bak"
            to="/rakip"
            bg={{ backgroundImage: `linear-gradient(180deg, rgba(0,0,0,.15), rgba(0,0,0,.65)), url(${PHOTO})`, backgroundPosition: '62% 48%', backgroundSize: '300%' }}
          />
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

function Feature({ title, label, text, cta, to, bg, pitch }: { title: ReactNode; label: string; text: string; cta: string; to: string; bg: CSSProperties; pitch?: boolean }) {
  return (
    <Link to={to} className="group w-[78%] shrink-0 snap-start sm:w-[46%] lg:w-auto">
      <div className="on-media relative grid aspect-square place-items-center overflow-hidden bg-cover transition duration-300 group-hover:brightness-110" style={bg}>
        {pitch &&
          DOTS.map(([x, y, c], i) => (
            <span key={i} className="absolute h-4 w-4 rounded-full border-2 border-black/40" style={{ left: `${x}%`, top: `${y}%`, background: c, transform: 'translate(-50%,-50%)' }} />
          ))}
        <h3 className="relative text-center font-display text-[clamp(34px,9vw,52px)] text-white drop-shadow-[0_2px_12px_rgba(0,0,0,.5)]">{title}</h3>
      </div>
      <div className="mt-4">
        <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand">{label}</div>
        <p className="mt-2 text-sm leading-relaxed text-white/65">{text}</p>
        <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-white group-hover:text-brand">
          {cta} <Icon name="arrow" size={14} />
        </span>
      </div>
    </Link>
  )
}

function Footer() {
  return (
    <footer className="on-media border-t border-white/10 text-white bg-[linear-gradient(180deg,#000_40%,#052e16_100%)]">
      <div className={`${wrap} grid gap-10 py-14 lg:grid-cols-[1fr_auto]`}>
        <div className="max-w-xs">
          <div className="flex items-center gap-2.5 text-lg font-extrabold">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand text-black">
              <Icon name="ball" size={18} />
            </span>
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
