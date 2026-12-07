import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useStore } from '../store/StoreContext'
import { Icon, Sheet } from '../components/ui'
import { myGroups, normalizeCode } from '../lib/groups'
import { formatDayHeader } from '../lib/utils'
import { attendanceInfo } from '../lib/home'
import type { Group } from '../types'

/** Kapak fotoğrafı ya da (yoksa) çim deseni */
const coverStyle = (g: Group, shade = 'linear-gradient(180deg, rgba(0,0,0,.1), rgba(0,0,0,.8))') => ({
  backgroundImage: g.coverUrl
    ? `${shade}, url(${g.coverUrl})`
    : `${shade}, repeating-linear-gradient(90deg, #15803d 0 40px, #16a34a 40px 80px)`,
})

/** Üye olunan gruplar, yeni grup kurma ve davet koduyla katılma */
export default function GroupsPage() {
  const store = useStore()
  const { data } = store
  const nav = useNavigate()
  const groups = myGroups(data)
  const me = data.currentUserId!
  const pending = data.joinRequests.filter((r) => r.playerId === me)

  const [name, setName] = useState('')
  const [isPublic, setIsPublic] = useState(true)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  /** Telefonda alttan açılan pencere (tasarım GL-B) */
  const [sheet, setSheet] = useState<'create' | 'join' | null>(null)

  const create = (e: React.FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 2) return
    const g = store.createGroup(name, isPublic)
    if (g) nav(`/grup/${g.id}?sekme=uyeler`)
  }
  const join = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    const c = normalizeCode(code)
    if (!c) return setError('Davet kodunu yaz.')
    // Davet sayfası grubu gösterir ve "gruptaki hesapsız kayıt benim" seçeneğini sunar
    nav(`/katil/${c}`)
  }

  const nextMatch = (gid: string) =>
    data.matches
      .filter((m) => m.groupId === gid && m.status === 'planned')
      .sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1))[0]

  const createFields = (
    <>
      <div>
        <label className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-[0.16em] text-muted" htmlFor="gname">Grup adı</label>
        <input id="gname" className="input bg-bg" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="Örn: Perşembe Akşamı Halı Saha" />
      </div>
      <label className="flex items-start gap-2.5 text-sm">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--color-brand)]" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
        <span>
          Maçlar herkese açık olsun
          <span className="block text-xs text-muted">Açık grupların maçları ana sayfada görünür. Gruba katılmak her zaman davet kodu ister.</span>
        </span>
      </label>
      <button type="submit" disabled={name.trim().length < 2} className="btn-hero w-full bg-brand py-3.5 text-black hover:brightness-110 disabled:opacity-40">
        <Icon name="plus" size={16} /> Grubu kur
      </button>
    </>
  )
  const joinFields = (
    <>
      <input
        className="input bg-bg text-center font-mono text-xl font-extrabold uppercase tracking-[0.35em]"
        maxLength={8}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="ABC123"
        aria-label="Davet kodu"
      />
      {error && <p className="text-xs font-medium text-red-500">{error}</p>}
      <button type="submit" disabled={code.trim().length < 4} className="btn-hero w-full border border-white/20 py-3.5 hover:border-brand hover:text-brand disabled:opacity-40">
        Katıl
      </button>
    </>
  )

  return (
    <div className="space-y-6 p-4 lg:px-0">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <span className="tag-pill">
            <span className="h-1.5 w-1.5 rounded-full bg-brand" />
            {groups.length} grup
          </span>
          <h1 className="mt-4 font-display text-[clamp(44px,9vw,64px)]">GRUPLARIM</h1>
        </div>
        <p className="hidden max-w-xs text-sm leading-relaxed text-white/65 sm:block">Halı saha ekiplerin: maçları planla, kadroyu kur, maçtan sonra oyla.</p>
      </div>

      {/* Telefon: Kur / Katıl ilk ekranda, alttan pencere açar (tasarım GL-B) */}
      <div className="grid grid-cols-2 gap-1.5 lg:hidden">
        <button onClick={() => setSheet('create')} className="btn-hero h-12 bg-brand text-black">
          <Icon name="plus" size={16} /> Grup kur
        </button>
        <button onClick={() => setSheet('join')} className="btn-hero h-12 border border-white/20">
          Kodla katıl
        </button>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <div className="space-y-5">
          {pending.map((r) => (
            <div key={r.groupId} className="flex items-center gap-3 border border-amber-500/60 bg-amber-500/8 p-4 text-sm">
              <Icon name="clock" size={20} className="shrink-0 text-amber-500" />
              <span className="flex-1">
                <b>{data.groups.find((g) => g.id === r.groupId)?.name ?? 'Grup'}</b>
                <span className="block text-xs text-muted">Katılma isteğin yöneticinin onayını bekliyor.</span>
              </span>
              <button className="min-h-11 text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted hover:text-ink" onClick={() => store.rejectJoinRequest(r.groupId, me)}>
                Geri çek
              </button>
            </div>
          ))}
          {groups.length === 0 && !pending.length && (
            <div className="flex flex-col items-center gap-3 border border-line px-6 py-12 text-center">
              <span className="grid h-12 w-12 place-items-center bg-brand text-black">
                <Icon name="users" size={24} />
              </span>
              <div className="font-display text-2xl">HENÜZ BİR GRUPTA DEĞİLSİN</div>
              <p className="max-w-sm text-sm text-muted">Kendi grubunu kur ve arkadaşlarına davet linki gönder ya da sana gelen davet koduyla bir gruba katıl.</p>
            </div>
          )}

          {/* Telefon: kompakt satırlar (tasarım GL-B) */}
          {groups.length > 0 && (
            <div className="border-t border-line lg:hidden">
              {groups.map((g) => {
                const next = nextMatch(g.id)
                const admin = g.adminIds.includes(me)
                const att = next ? attendanceInfo(next) : null
                return (
                  <Link key={g.id} to={`/grup/${g.id}`} className="flex min-h-[72px] items-center gap-3 border-b border-line py-2.5">
                    <span className="h-13 w-13 shrink-0 bg-cover bg-center" style={coverStyle(g, 'linear-gradient(rgba(0,0,0,.05), rgba(0,0,0,.3))')} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate font-display text-[17px]">{g.name.toLocaleUpperCase('tr')}</span>
                        {admin && <span className="shrink-0 bg-amber-500 px-1 text-[9px] font-extrabold tracking-[0.1em] text-black">YÖN</span>}
                      </span>
                      <span className="mt-1 block truncate text-[11px] text-muted">
                        {g.memberIds.length} üye ·{' '}
                        {next ? (
                          <>
                            <b className="text-brand">{formatDayHeader(next.date)} {next.time}</b>
                            {att && ` · ${att.yes}/${att.need}`}
                          </>
                        ) : g.isPublic ? (
                          'Açık · maç yok'
                        ) : (
                          'Özel · maç yok'
                        )}
                      </span>
                    </span>
                    <Icon name="arrow" size={18} className="shrink-0 text-muted" />
                  </Link>
                )
              })}
            </div>
          )}

          {/* Masaüstü: kapaklı grup kartları (tasarım G1A) */}
          <div className="hidden gap-6 sm:grid-cols-2 lg:grid">
            {groups.map((g) => {
              const next = nextMatch(g.id)
              const admin = g.adminIds.includes(me)
              return (
                <Link key={g.id} to={`/grup/${g.id}`} className="group block">
                  <div className="on-media relative flex aspect-video items-end bg-cover bg-center p-4 transition duration-300 group-hover:brightness-110" style={coverStyle(g)}>
                    {admin && <span className="absolute left-3 top-3 bg-amber-500 px-1.5 py-0.5 text-[9px] font-extrabold tracking-[0.12em] text-black">YÖNETİCİ</span>}
                    <span className="font-display text-[clamp(26px,6vw,32px)] text-white drop-shadow-[0_2px_12px_rgba(0,0,0,.5)]">{g.name.toLocaleUpperCase('tr')}</span>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between gap-3">
                    {next ? (
                      <span className="truncate text-[10px] font-extrabold uppercase tracking-[0.16em] text-brand">
                        Sıradaki · {formatDayHeader(next.date)} · {next.time}
                      </span>
                    ) : (
                      <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-muted">Planlanmış maç yok</span>
                    )}
                    <span className="shrink-0 text-[11px] text-muted">
                      {g.memberIds.length} üye · {g.isPublic ? 'Açık' : 'Özel'}
                    </span>
                  </div>
                </Link>
              )
            })}
          </div>
        </div>

        {/* Masaüstü: Grup kur / katıl kutuları (tasarım G2A) */}
        <div className="hidden space-y-3 lg:block">
          <form onSubmit={create} className="space-y-3 border border-line bg-surface p-4">
            <h2 className="font-display text-[22px]">YENİ GRUP KUR</h2>
            {createFields}
          </form>
          <form onSubmit={join} className="space-y-3 border border-line bg-surface p-4">
            <h2 className="font-display text-[22px]">DAVET KODUYLA KATIL</h2>
            {joinFields}
          </form>
        </div>
      </div>

      <Sheet open={sheet === 'create'} onClose={() => setSheet(null)} title="Yeni grup kur">
        <SheetForm onSubmit={create}>{createFields}</SheetForm>
      </Sheet>
      <Sheet open={sheet === 'join'} onClose={() => setSheet(null)} title="Davet koduyla katıl">
        <SheetForm onSubmit={join}>{joinFields}</SheetForm>
      </Sheet>
    </div>
  )
}

const SheetForm = ({ onSubmit, children }: { onSubmit: (e: React.FormEvent) => void; children: ReactNode }) => (
  <form onSubmit={onSubmit} className="space-y-3 p-1">
    {children}
  </form>
)
