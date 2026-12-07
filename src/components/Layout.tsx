import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useEffect, useMemo } from 'react'
import { playerSummary } from '../lib/stats'
import { fmtGeneral, ratingColor } from '../lib/utils'
import { useStore } from '../store/StoreContext'
import { Avatar, Icon } from './ui'
import { adminGroups } from '../lib/groups'
import { setTheme, useTheme } from '../lib/theme'
import ProfileMenu from './ProfileMenu'
import type { Player } from '../types'

const NAV = [
  { to: '/', label: 'Ana sayfa', icon: 'home', end: true, auth: false },
  { to: '/kadro', label: 'Kadro Kur', icon: 'lineup', end: false, auth: false },
  { to: '/rakip', label: 'Rakip Bul', icon: 'megaphone', end: false, auth: false },
  { to: '/gruplarim', label: 'Gruplarım', icon: 'users', end: false, auth: true },
]

function Logo({ club }: { club?: string }) {
  return (
    <Link to="/" className="flex items-center gap-2.5 font-extrabold tracking-tight">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand text-white">
        <Icon name="ball" size={18} />
      </span>
      <span className="flex flex-col leading-tight">
        <span className="text-lg">
          Halı<span className="text-brand">saha</span>
        </span>
        {club && <span className="max-w-56 truncate text-[11px] font-medium text-muted">{club}</span>}
      </span>
    </Link>
  )
}

/** Koyu tasarıma geçmiş sayfalar ("/" ile biten önek eşleşir) */
const DARK_ROUTES = ['/', '/kadro', '/gruplarim', '/grup/']
/** Oyuncu kartı ekranı (yeni oyuncu ve düzenleme formları hariç) */
const PLAYER_DETAIL = /^\/oyuncu\/(?!yeni$)[^/]+$/
/** Maç detay sayfası (maç oluşturma, oy verme ve skor girme sayfaları hariç) */
const MATCH_DETAIL = /^\/mac\/(?!yeni$)[^/]+$/

const LANDING_NAV = [
  { to: '/', label: 'Ana sayfa', end: true },
  { to: '/kadro', label: 'Kadro kur', end: false },
  { to: '/rakip', label: 'Rakip bul', end: false },
  { to: '/rating-nasil', label: 'Rating nasıl?', end: false },
]

/** Koyu ana sayfanın ince, köşesiz üst menüsü (tasarım 1A). Üyeye profil ve "Maç oluştur" gösterir. */
function LandingHeader({ me, myGeneral, myMatches, canCreate }: { me?: Player; myGeneral: number | null; myMatches: number; canCreate: boolean }) {
  const { pathname } = useLocation()
  const links = me ? NAV.map((n) => ({ to: n.to, label: n.label, end: n.end })) : LANDING_NAV
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-bg/80 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-10 px-5 lg:h-[60px] lg:px-6">
        <Link to="/" className="flex items-center gap-2.5">
          <span className="grid h-7 w-7 place-items-center bg-brand text-black">
            <Icon name="ball" size={16} />
          </span>
          <span className="font-display text-[17px] text-white">HALISAHA</span>
        </Link>
        <nav className="hidden items-center gap-7 text-[11px] font-bold uppercase tracking-[0.14em] lg:flex">
          {links.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => (isActive ? 'text-brand' : 'text-white/60 hover:text-white')}>
              {n.label}
            </NavLink>
          ))}
        </nav>
        {me ? (
          <div className="ml-auto flex items-center gap-4">
            {canCreate && (
              <Link to="/mac/yeni" className="hidden bg-brand px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.14em] text-black hover:brightness-110 lg:inline-flex">
                + Maç oluştur
              </Link>
            )}
            <ProfileMenu me={me} general={myGeneral} matches={myMatches}>
              <span className="hidden max-w-40 truncate text-xs font-semibold text-white sm:inline">{me.name}</span>
              <span
                className="px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums"
                style={{ background: myGeneral != null ? ratingColor(myGeneral) + '26' : 'rgba(255,255,255,.08)', color: myGeneral != null ? ratingColor(myGeneral) : '#9aa0a6' }}
                title="Genel ratingin"
              >
                {myGeneral != null ? fmtGeneral(myGeneral) : '–'}
              </span>
              <Avatar player={me} size={30} color="#22c55e" />
            </ProfileMenu>
          </div>
        ) : (
          <div className="ml-auto flex items-center gap-5 text-[11px] font-bold uppercase tracking-[0.14em]">
            <ThemeToggle />
            <Link to="/giris" state={{ from: pathname }} className="text-white/75 hover:text-white">Giriş yap</Link>
            <Link to="/kayit" className="bg-brand px-4 py-2.5 text-black hover:brightness-110">Kayıt ol</Link>
          </div>
        )}
      </div>
    </header>
  )
}

/** Koyu / açık tema düğmesi: bir sonraki temanın simgesini gösterir */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const theme = useTheme()
  const next = theme === 'dark' ? 'light' : 'dark'
  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      className={`grid h-8 w-8 shrink-0 place-items-center text-white/70 hover:text-brand ${className}`}
      aria-label={next === 'light' ? 'Açık temaya geç' : 'Koyu temaya geç'}
      title={next === 'light' ? 'Açık tema (beyaz zemin)' : 'Koyu tema'}
    >
      <Icon name={next === 'light' ? 'sun' : 'moon'} size={18} />
    </button>
  )
}

/** Uygulama çerçevesi. Giriş zorunlu değil; giriş yapılmadıysa sağ üstte "Giriş yap" gösterilir.
 *  Mobil: üst bar + alt menü. Masaüstü (lg+): menülü üst başlık. */
export default function Layout() {
  const { data, syncError, clearSyncError } = useStore()
  const me = data.players.find((p) => p.id === data.currentUserId)
  const { pathname } = useLocation()
  const nav = NAV.filter((n) => !n.auth || me)
  // Yeni (koyu) tasarıma geçmiş sayfalar; giriş yapmamış ziyaretçinin ana sayfası ayrıca tam genişlikte (Landing)
  const dark = DARK_ROUTES.some((r) => (r.endsWith('/') ? pathname.startsWith(r) : pathname === r)) || MATCH_DETAIL.test(pathname) || PLAYER_DETAIL.test(pathname)
  const landing = pathname === '/' && !me
  // Yeni tasarımlı sayfaların teması kullanıcının seçimi (koyu / açık)
  const theme = useTheme()
  const themeClass = dark ? (theme === 'light' ? 'theme-light' : 'theme-dark') : ''
  // Sayfa kenarından çekince (overscroll) zemin rengi aynı kalsın
  useEffect(() => {
    const root = document.documentElement.classList
    root.toggle('theme-dark', themeClass === 'theme-dark')
    root.toggle('theme-light', themeClass === 'theme-light')
  }, [themeClass])
  // Genel rating (kimlik): tüm gruplardaki maçlardan
  const mySummary = useMemo(() => (me ? playerSummary(data, me) : null), [data, me])
  const myGeneral = mySummary ? mySummary.general : null
  const myMatches = mySummary?.matches ?? 0
  const canCreate = !!me && adminGroups(data).length > 0
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <div className={`flex min-h-screen flex-col ${themeClass}`}>
      {dark ? <LandingHeader me={me} myGeneral={myGeneral} myMatches={myMatches} canCreate={canCreate} /> : (
      <header className="sticky top-0 z-40 border-b border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-6 px-4 lg:h-16 lg:px-6">
          <div className="lg:hidden">
            <Logo />
          </div>
          <div className="hidden lg:block">
            <Logo />
          </div>

          {/* Masaüstü menü */}
          <nav className="hidden flex-1 items-center gap-1 lg:flex">
            {nav.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  `relative flex h-16 items-center gap-2 px-3 text-sm font-semibold transition ${
                    isActive ? 'text-brand' : 'text-muted hover:text-ink'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon name={n.icon} size={18} />
                    {n.label}
                    {isActive && <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-brand" />}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            {canCreate && (
              <Link to="/mac/yeni" className="btn-primary hidden py-2 lg:inline-flex">
                <Icon name="plus" size={18} /> Maç oluştur
              </Link>
            )}
            {me ? (
              <ProfileMenu me={me} general={myGeneral} matches={myMatches}>
              <span className="flex items-center gap-2 rounded-full bg-surface-2 py-1 pl-3 pr-1 text-xs hover:bg-line lg:text-sm">
                <span className="max-w-28 truncate font-medium lg:max-w-40">{me.name}</span>
                <span
                  className="rounded-md px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums"
                  style={{ background: myGeneral != null ? ratingColor(myGeneral) + '26' : '#e2e8f0', color: myGeneral != null ? ratingColor(myGeneral) : '#64748b' }}
                  title="Genel ratingin"
                >
                  {myGeneral != null ? fmtGeneral(myGeneral) : '–'}
                </span>
                <Avatar player={me} size={28} color="#16a34a" />
              </span>
              </ProfileMenu>
            ) : (
              <Link to="/giris" state={{ from: pathname }} className="btn-primary py-2 text-sm">
                Giriş yap
              </Link>
            )}
          </div>
        </div>
      </header>
      )}

      {syncError && (
        <div role="alert" className="mx-auto mt-2 flex w-full max-w-6xl items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800 lg:px-6">
          <span className="flex-1">Kaydedilemedi: {syncError}</span>
          <button onClick={clearSyncError} className="font-semibold hover:underline">Kapat</button>
        </div>
      )}
      <main className={landing ? 'w-full flex-1 pb-16 lg:pb-0' : 'mx-auto w-full max-w-2xl flex-1 pb-24 lg:max-w-6xl lg:px-6 lg:pb-10 lg:pt-2'}>
        <Outlet />
      </main>

      {/* Mobil alt menü */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-2xl">
          {nav.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                `flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium ${isActive ? 'text-brand' : 'text-muted'}`
              }
            >
              <Icon name={n.icon} size={22} />
              {n.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
