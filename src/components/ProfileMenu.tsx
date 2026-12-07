import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useStore } from '../store/StoreContext'
import { fmtGeneral, ratingColor } from '../lib/utils'
import { setTheme, useTheme } from '../lib/theme'
import { realGroups } from '../lib/home'
import { Avatar, Icon } from './ui'
import type { Player } from '../types'

/**
 * Sağ üstteki profil menüsü (tasarım M2): kimlik başlığı, Oyuncu kartım, Ayarlar, tema anahtarı, çıkış.
 * Tetikleyici (isim + rating + avatar) dışarıdan verilir; açılan kutu her sayfada seçili temayla çizilir.
 */
export default function ProfileMenu({ me, general, matches, children }: { me: Player; general: number | null; matches: number; children: ReactNode }) {
  const store = useStore()
  const nav = useNavigate()
  const { pathname } = useLocation()
  const theme = useTheme()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const group = realGroups(store.data).find((g) => g.memberIds.includes(me.id))

  // Sayfa değişince kapan; dışarı tıklayınca ve Esc ile kapan
  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const item = 'flex items-start gap-3 border-t border-line px-4 py-3 text-[13px] font-semibold text-ink hover:bg-surface-2'
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" title="Hesabım" className="flex items-center gap-2">
        {children}
        <Icon name="back" size={12} className={`hidden transition sm:block ${open ? 'rotate-90' : '-rotate-90'}`} />
      </button>
      {open && (
        <div role="menu" className={`${theme === 'light' ? 'theme-light' : 'theme-dark'} absolute right-0 top-[calc(100%+10px)] z-50 w-[290px] border border-line bg-surface shadow-[0_18px_40px_rgba(0,0,0,.45)]`}>
          <div className="flex items-center gap-3 p-4" style={{ background: 'linear-gradient(135deg, color-mix(in srgb, var(--color-brand) 22%, var(--color-surface)), var(--color-surface))' }}>
            <Avatar player={me} size={44} color="#16a34a" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-extrabold">{me.name}</span>
              <span className="mt-0.5 block truncate text-[11px] text-muted">{[group?.name, `${matches} maç`].filter(Boolean).join(' · ')}</span>
            </span>
            <span className="text-center">
              <span className="block font-display text-[26px]" style={{ color: general != null ? ratingColor(general) : undefined }}>{general != null ? fmtGeneral(general) : '–'}</span>
              <span className="text-[8px] font-extrabold uppercase tracking-[0.16em] text-muted">Genel</span>
            </span>
          </div>
          <Link role="menuitem" to={`/oyuncu/${me.id}`} className={item}>
            <Icon name="lineup" size={18} className="mt-px text-brand" />
            <span>
              Oyuncu kartım
              <span className="mt-0.5 block text-[11px] font-medium text-muted">Rating, özellikler, maçların</span>
            </span>
          </Link>
          <Link role="menuitem" to="/ayarlar" className={item}>
            <Icon name="settings" size={18} className="mt-px text-muted" />
            <span>
              Ayarlar
              <span className="mt-0.5 block text-[11px] font-medium text-muted">Hesap, şifre, görünüm, veriler</span>
            </span>
          </Link>
          <div className="flex items-center justify-between border-t border-line px-4 py-2.5 text-xs text-muted">
            Tema
            <span className="flex border border-line" role="radiogroup" aria-label="Tema">
              {(['dark', 'light'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={theme === t}
                  onClick={() => setTheme(t)}
                  className={`px-2.5 py-1 text-[10px] font-extrabold tracking-[0.1em] ${theme === t ? 'bg-brand text-black' : 'text-ink'}`}
                >
                  {t === 'dark' ? 'KOYU' : 'AÇIK'}
                </button>
              ))}
            </span>
          </div>
          <button
            role="menuitem"
            type="button"
            onClick={() => {
              store.logout()
              nav('/', { replace: true })
            }}
            className="block w-full border-t border-line px-4 py-3 text-left text-xs font-semibold text-red-500 hover:bg-surface-2"
          >
            Çıkış yap
          </button>
        </div>
      )}
    </div>
  )
}
