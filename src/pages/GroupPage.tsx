import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useGroupAccess, useStore } from '../store/StoreContext'
import { Avatar, ConfirmButton, EmptyState, Icon, PageHeader, Sheet } from '../components/ui'
import { positionText } from '../lib/constants'
import JoinRequests from '../components/JoinRequests'
import GroupRanking from '../components/GroupRanking'
import CoverPicker from '../components/CoverPicker'
import { FixtureTable, groupByDay } from '../components/home/MatchFeed'
import { playerSummary } from '../lib/stats'
import { fmtGeneral, ratingColor } from '../lib/utils'
import { useIsDesktop } from '../lib/hooks'
import { membersOf } from '../lib/groups'
import { newRoomId } from '../lib/arena/net'
import { REMOTE } from '../lib/supabase'
import type { AppData, Group, Match, Player } from '../types'

type Tab = 'maclar' | 'siralama' | 'uyeler' | 'yonetim'

export default function GroupPage() {
  const { id } = useParams()
  const { data } = useStore()
  const nav = useNavigate()
  const { group, isMember, canEdit } = useGroupAccess(id)
  const [params, setParams] = useSearchParams()
  const isDesktop = useIsDesktop()
  const requested = params.get('sekme') === 'ayarlar' ? 'yonetim' : params.get('sekme')
  // Masaüstü sekmeleri; telefonda "Yönetim" de sekme (tasarım GY-C), masaüstünde sağdan açılan panel
  const tabs: Tab[] = isMember ? ['maclar', 'siralama', 'uyeler'] : ['maclar']
  const mobileTabs: Tab[] = isMember ? [...tabs, 'yonetim'] : tabs
  const tab: Tab = (isDesktop ? tabs : mobileTabs).includes(requested as Tab) ? (requested as Tab) : 'maclar'
  const setTab = (t: Tab) => setParams(t === 'maclar' ? {} : { sekme: t }, { replace: true })
  // Masaüstünde ?sekme=yonetim (ya da eski ?sekme=ayarlar) yönetim panelini açar
  const [panel, setPanel] = useState(isMember && isDesktop && requested === 'yonetim')
  const openManage = () => (isDesktop ? setPanel(true) : setTab('yonetim'))
  const [copied, setCopied] = useState(false)

  if (!group || (!group.isPublic && !isMember))
    return (
      <div className="p-4">
        <PageHeader title="Grup" />
        <EmptyState
          title={group ? 'Bu grup özel' : 'Grup bulunamadı'}
          text={group ? 'Grubu görmek için yöneticisinden davet kodu iste.' : undefined}
          action={<Link to="/gruplarim" className="btn-ghost">Gruplarım</Link>}
        />
      </div>
    )

  const pendingRequests = canEdit ? data.joinRequests.filter((r) => r.groupId === group.id).length : 0
  const myRequest = data.joinRequests.some((r) => r.groupId === group.id && r.playerId === data.currentUserId)
  const matchCount = data.matches.filter((m) => m.groupId === group.id).length
  const stats = groupStats(data, group)
  const copyInvite = async () => {
    const link = inviteLink(group)
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Davet linkini kopyala:', link)
    }
  }

  return (
    <div className="pb-6">
      {/* Geniş kapak, dev ad (tasarım G3A); kapak yoksa çim desenli zemin */}
      <div
        className="on-media relative flex min-h-48 items-end overflow-hidden bg-cover bg-center text-white sm:min-h-72 lg:mt-2 lg:min-h-80"
        style={{
          backgroundImage: group.coverUrl
            ? `linear-gradient(180deg, rgba(0,0,0,.25) 0%, rgba(0,0,0,.15) 40%, rgba(0,0,0,.9) 100%), url(${group.coverUrl})`
            : 'linear-gradient(180deg, rgba(0,0,0,.1) 0%, rgba(0,0,0,.85) 100%), repeating-linear-gradient(90deg, #15803d 0 48px, #16a34a 48px 96px)',
        }}
      >
        <button onClick={() => nav(-1)} className="absolute left-3 top-3 grid h-10 w-10 place-items-center rounded-full border border-white/25 bg-black/50 hover:bg-black/70" aria-label="Geri">
          <Icon name="back" />
        </button>
        <div className="relative flex w-full flex-wrap items-end gap-4 px-4 pb-5 pt-16 lg:px-7">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em]">
              <span className="border border-white/25 px-2 py-1">{group.memberIds.length} üye</span>
              <span className="border border-white/25 px-2 py-1">{group.isPublic ? 'Herkese açık' : 'Özel'}</span>
              {canEdit && <span className="bg-amber-500 px-2 py-1 text-black">Yöneticisin</span>}
              {group.demo && <span className="border border-white/25 px-2 py-1">Örnek grup</span>}
            </div>
            <h1 className="mt-3 font-display text-[clamp(36px,8vw,72px)] drop-shadow-[0_2px_12px_rgba(0,0,0,.5)]">{group.name.toLocaleUpperCase('tr')}</h1>
          </div>
          <div className="flex items-center gap-2">
            {isMember && REMOTE && !group.demo && (
              <button
                onClick={() => nav(`/arena/${newRoomId()}?grup=${group.id}`, { state: { host: true } })}
                className="flex items-center gap-2 border border-white/25 bg-black/50 px-3.5 py-2.5 text-[11px] font-extrabold uppercase tracking-[0.12em] hover:bg-black/70"
                title="Grup arkadaşlarınla tarayıcıda mini maç oyna"
              >
                <Icon name="ball" size={16} />
                <span className="hidden sm:inline">Mini maç</span>
              </button>
            )}
            {isMember && !group.demo && (
              <button
                onClick={copyInvite}
                className="flex items-center gap-2 bg-brand px-3.5 py-2.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-black hover:brightness-110"
                title={`Davet kodu: ${group.inviteCode}`}
              >
                <Icon name={copied ? 'check' : 'link'} size={16} />
                <span className="hidden sm:inline">{copied ? 'Kopyalandı' : 'Davet et'}</span>
              </button>
            )}
            {isMember && (
              <button
                onClick={openManage}
                className="relative grid h-11 w-11 place-items-center border border-white/25 bg-black/50 hover:bg-black/70"
                aria-label={pendingRequests ? `Grup yönetimi, ${pendingRequests} katılma isteği` : 'Grup yönetimi'}
                title="Davet, istekler ve ayarlar"
              >
                <Icon name="settings" size={18} />
                {pendingRequests > 0 && (
                  <span className="absolute -right-2 -top-2 grid h-5 min-w-5 place-items-center bg-amber-500 px-1 text-[10px] font-extrabold text-black">{pendingRequests}</span>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
      {!isMember && !group.demo && (
        <p className="px-4 pt-3 text-xs text-muted lg:px-0">
          {myRequest ? 'Katılma isteğin yöneticinin onayını bekliyor.' : 'Bu gruba katılmak için yöneticisinden davet kodu ya da linki iste.'}
        </p>
      )}

      {/* Telefon: grubun rakamları (tasarım GD-C) */}
      <div className="grid grid-cols-4 border-b border-line lg:hidden">
        <MiniStat value={group.memberIds.length} label="Üye" />
        <MiniStat value={stats.matches} label="Maç" />
        <MiniStat value={stats.avg != null ? fmtGeneral(stats.avg) : '–'} label="Ort. güç" color={stats.avg != null ? ratingColor(stats.avg) : undefined} />
        <MiniStat value={stats.next ? `${new Date(`${stats.next.date}T00:00`).toLocaleDateString('tr-TR', { weekday: 'short' })} ${stats.next.time}` : '–'} label="Sıradaki" color="#22c55e" small />
      </div>

      {/* Telefon: tam genişlik kare sekmeler (tasarım GD-C), yönetim dahil (GY-C) */}
      <div className="mx-4 mt-4 lg:hidden">
        <div className="grid border border-white/20" style={{ gridTemplateColumns: `repeat(${mobileTabs.length}, minmax(0, 1fr))` }} role="tablist">
          {mobileTabs.map((t, i) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`relative h-11 text-[10px] font-extrabold uppercase tracking-[0.08em] ${i ? 'border-l border-white/20' : ''} ${tab === t ? 'bg-brand text-black' : 'text-white/80'}`}
            >
              {TAB_LABEL[t]}
              {t === 'yonetim' && pendingRequests > 0 && (
                <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center bg-amber-500 px-0.5 text-[9px] text-black">{pendingRequests}</span>
              )}
            </button>
          ))}
        </div>
        {canEdit && !group.demo && tab === 'maclar' && (
          <div className="mt-3 flex justify-end">
            <Link to={`/mac/yeni?grup=${group.id}`} className="btn-hero h-11 bg-brand text-black">+ Maç oluştur</Link>
          </div>
        )}
      </div>

      {/* Masaüstü: alt çizgili sekmeler (tasarım G4A) */}
      <nav className="mx-4 mt-5 hidden items-end gap-6 overflow-x-auto border-b border-white/12 sm:gap-8 lg:mx-0 lg:flex" role="tablist">
        {tabs.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`shrink-0 border-b-2 pb-3.5 text-xs font-extrabold uppercase tracking-[0.14em] ${tab === t ? 'border-brand text-ink' : 'border-transparent text-white/55 hover:text-ink'}`}
          >
            {TAB_LABEL[t]}
            {t === 'maclar' && <span className="ml-1 text-brand">{matchCount}</span>}
            {t === 'uyeler' && <span className="ml-1 text-muted">{group.memberIds.length}</span>}
          </button>
        ))}
        {canEdit && !group.demo && (
          <Link to={`/mac/yeni?grup=${group.id}`} className="ml-auto shrink-0 pb-3.5 text-xs font-extrabold uppercase tracking-[0.14em] text-brand hover:brightness-110">
            + Maç oluştur
          </Link>
        )}
      </nav>
      <div className="p-4 lg:px-0">
        {tab === 'maclar' && <MatchesTab group={group} canEdit={canEdit} data={data} />}
        {tab === 'siralama' && <GroupRanking group={group} />}
        {tab === 'uyeler' && <MembersTab group={group} canEdit={canEdit} />}
        {tab === 'yonetim' && isMember && <ManageContent group={group} canEdit={canEdit} />}
      </div>

      {panel && <ManagePanel group={group} canEdit={canEdit} onClose={() => setPanel(false)} />}
    </div>
  )
}

const TAB_LABEL: Record<Tab, string> = { maclar: 'Maçlar', siralama: 'Sıralama', uyeler: 'Üyeler', yonetim: 'Yönetim' }

/** Telefondaki rakam şeridi için: maç sayısı, ortalama genel güç, sıradaki maç */
const groupStats = (data: AppData, group: Group) => {
  const matches = data.matches.filter((m) => m.groupId === group.id)
  const next = matches
    .filter((m) => m.status === 'planned')
    .sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1))[0]
  const generals = membersOf(data, group)
    .map((p) => playerSummary(data, p))
    .filter((x) => x.generalMatches > 0)
    .map((x) => x.general)
  return { matches: matches.length, next, avg: generals.length ? generals.reduce((a, b) => a + b, 0) / generals.length : null }
}

const MiniStat = ({ value, label, color, small }: { value: ReactNode; label: string; color?: string; small?: boolean }) => (
  <div className="border-l border-line px-3 py-3 first:border-l-0">
    <div className={`truncate font-display capitalize ${small ? 'text-[15px] leading-[22px]' : 'text-[22px]'}`} style={{ color }}>
      {value}
    </div>
    <div className="mt-1 text-[8px] font-extrabold uppercase tracking-[0.14em] text-muted">{label}</div>
  </div>
)

// Site # tabanlı yönlendirme kullanıyor: .../#/katil/<kod>
const inviteLink = (group: Group) => `${window.location.origin}${window.location.pathname}#/katil/${group.inviteCode}`

const SectionTitle = ({ children }: { children: ReactNode }) => <div className="mb-2.5 text-[10px] font-extrabold uppercase tracking-[0.16em] text-muted">{children}</div>

/** Sağdan açılan grup yönetimi (tasarım G7A): kapak, davet, katılma istekleri, ayarlar */
function ManagePanel({ group, canEdit, onClose }: { group: Group; canEdit: boolean; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal aria-label="Grup yönetimi">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative flex h-full w-full max-w-md flex-col border-l border-line bg-bg shadow-2xl">
        <div className="flex items-center justify-between border-b border-line px-5 py-4 pt-[max(1rem,env(safe-area-inset-top))]">
          <h2 className="font-display text-xl">GRUP YÖNETİMİ</h2>
          <button onClick={onClose} className="p-1.5 hover:bg-surface-2" aria-label="Kapat">
            <Icon name="close" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 pb-[max(2rem,env(safe-area-inset-bottom))]">
          <ManageContent group={group} canEdit={canEdit} />
        </div>
      </div>
    </div>
  )
}

/** Davet, katılma istekleri, kapak ve ayarlar: masaüstünde panelde, telefonda Yönetim sekmesinde */
function ManageContent({ group, canEdit }: { group: Group; canEdit: boolean }) {
  const store = useStore()
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    const link = inviteLink(group)
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Davet linkini kopyala:', link)
    }
  }
  return (
    <div className="space-y-6">
          {!group.demo && (
            <section>
              <SectionTitle>Davet</SectionTitle>
              <div className="flex flex-wrap items-center gap-3 border border-line p-4">
                <div className="min-w-0 flex-1 font-mono text-xl font-extrabold tracking-[0.25em]">{group.inviteCode}</div>
                <button onClick={copy} className="btn-hero bg-brand py-2.5 text-black hover:brightness-110">
                  <Icon name={copied ? 'check' : 'link'} size={15} /> {copied ? 'Kopyalandı' : 'Linki kopyala'}
                </button>
                {canEdit && (
                  <button onClick={() => store.regenerateInviteCode(group.id)} className="basis-full text-left text-xs font-semibold text-muted hover:text-ink" title="Eski kod geçersiz olur">
                    Kodu yenile (eski kod geçersiz olur)
                  </button>
                )}
              </div>
            </section>
          )}
          {canEdit && !group.demo && <JoinRequests group={group} />}
          {canEdit && !group.demo && (
            <section>
              <SectionTitle>Kapak fotoğrafı</SectionTitle>
              <CoverPicker group={group} />
            </section>
          )}
          {!group.demo && (
            <section>
              <SectionTitle>Ayarlar</SectionTitle>
              <SettingsTab group={group} canEdit={canEdit} />
            </section>
          )}
    </div>
  )
}

/** Grubun maçları (tasarım G5A): ana sayfadaki fikstür tablosunun aynısı */
function MatchesTab({ group, canEdit, data }: { group: Group; canEdit: boolean; data: AppData }) {
  const [view, setView] = useState<'all' | 'upcoming' | 'finished'>('all')
  const { upcoming, finished } = useMemo(() => {
    const matches = data.matches.filter((m) => m.groupId === group.id)
    const key = (m: Match) => m.date + m.time
    return {
      upcoming: matches.filter((m) => m.status === 'planned').sort((a, b) => (key(a) < key(b) ? -1 : 1)),
      finished: matches.filter((m) => m.status === 'finished').sort((a, b) => (key(a) < key(b) ? 1 : -1)),
    }
  }, [data.matches, group.id])
  const list = view === 'upcoming' ? upcoming : view === 'finished' ? finished : [...upcoming, ...finished]
  const tab = (id: typeof view, label: string) => (
    <button type="button" onClick={() => setView(id)} aria-pressed={view === id} className={view === id ? 'text-brand' : 'text-white/50 hover:text-ink'}>
      {label}
    </button>
  )
  return (
    <div className="max-w-3xl">
      <div className="mb-3 flex gap-5 text-[11px] font-extrabold uppercase tracking-[0.12em]">
        {tab('all', 'Tümü')}
        {tab('upcoming', `Yaklaşan ${upcoming.length}`)}
        {tab('finished', `Biten ${finished.length}`)}
      </div>
      <FixtureTable
        days={groupByDay(list)}
        votes={data.votes}
        me={data.currentUserId}
        empty={
          view === 'finished'
            ? 'Maçlar bitince sonuçlar ve ratingler burada listelenir.'
            : canEdit
              ? 'Yeni maç oluştur, üyeler katılımlarını bildirsin.'
              : 'Yönetici maç oluşturunca burada görünecek.'
        }
      />
    </div>
  )
}

/** Üyeler sekmesi: liste, roller ve (yöneticiye) üye işlemleri */
function MembersTab({ group, canEdit }: { group: Group; canEdit: boolean }) {
  const store = useStore()
  const { data } = store
  const members = membersOf(data, group)
  const [selected, setSelected] = useState<Player | null>(null)
  const hasAccount = (pid: string) => data.accounts.some((a) => a.playerId === pid)
  const me = data.currentUserId
  return (
    <div className="max-w-2xl space-y-3">
      {canEdit && (
        <div className="space-y-2">
          <Link to={`/oyuncu/yeni?grup=${group.id}`} className="btn-hero border border-dashed border-brand text-brand hover:bg-brand-soft">
            <Icon name="plus" size={15} /> Hesapsız oyuncu ekle
          </Link>
          <p className="text-xs text-muted">
            Arkadaşların davet linkiyle kendi hesaplarıyla katılma isteği gönderir, sen onaylarsın. Hesabı olmayanları buradan ekleyip kadroya koyabilirsin; maçlarda oy alırlar. Sonradan hesap açıp katılmak istediklerinde, isteği onaylarken hesapsız kayıtla birleştirebilirsin, ratingleri hesaplarına geçer.
          </p>
        </div>
      )}
      <div className="border border-line bg-surface">
        {members.map((p) => {
          const admin = group.adminIds.includes(p.id)
          const s = playerSummary(data, p)
          return (
            <div key={p.id} className={`flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-b-0 ${p.id === me ? 'bg-brand-soft' : ''}`}>
              <Link to={`/oyuncu/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                <Avatar player={p} size={34} />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 truncate text-[13px] font-bold">
                    {p.name}
                    {p.id === me && <span className="text-[10px] font-semibold text-brand">(sen)</span>}
                    {admin && <span className="bg-amber-500 px-1 text-[9px] font-extrabold tracking-[0.08em] text-black">YÖN</span>}
                    {!hasAccount(p.id) && !group.demo && <span className="border border-line px-1 text-[9px] font-extrabold tracking-[0.08em] text-muted">HESAPSIZ</span>}
                  </div>
                  <div className="text-[11px] text-muted">{positionText(p)}</div>
                </div>
              </Link>
              <span className="font-display text-lg tabular-nums" style={{ color: ratingColor(s.general) }} title="Genel rating">
                {fmtGeneral(s.general)}
              </span>
              {canEdit && p.id !== me && (
                <button onClick={() => setSelected(p)} className="p-1.5 text-muted hover:bg-surface-2 hover:text-ink" aria-label={`${p.name} için işlemler`}>
                  <Icon name="settings" size={16} />
                </button>
              )}
            </div>
          )
        })}
      </div>

      <Sheet open={!!selected} onClose={() => setSelected(null)} title={selected?.name ?? ''}>
        {selected && (
          <div className="space-y-1">
            {group.adminIds.includes(selected.id) ? (
              <button className="w-full px-3 py-3 text-left text-sm hover:bg-surface-2" onClick={() => { store.setAdmin(group.id, selected.id, false); setSelected(null) }}>
                Yöneticilikten çıkar
              </button>
            ) : (
              hasAccount(selected.id) && (
                <button className="w-full px-3 py-3 text-left text-sm hover:bg-surface-2" onClick={() => { store.setAdmin(group.id, selected.id, true); setSelected(null) }}>
                  Yönetici yap
                </button>
              )
            )}
            {!hasAccount(selected.id) && (
              <Link to={`/oyuncu/${selected.id}/duzenle`} className="block w-full px-3 py-3 text-left text-sm hover:bg-surface-2">
                Profili düzenle
              </Link>
            )}
            <div className="p-1">
              <ConfirmButton
                danger
                className="w-full px-2 py-2 text-left text-sm text-red-500 hover:bg-red-500/10"
                question={`${selected.name} gruptan çıkarılacak. Geçmiş maçları ve oyları korunur.`}
                onConfirm={() => { store.removeMember(group.id, selected.id); setSelected(null) }}
              >
                Gruptan çıkar
              </ConfirmButton>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  )
}

function SettingsTab({ group, canEdit }: { group: Group; canEdit: boolean }) {
  const store = useStore()
  const nav = useNavigate()
  const me = store.data.currentUserId!
  const [name, setName] = useState(group.name)
  const onlyAdmin = canEdit && group.adminIds.length === 1 && group.memberIds.length > 1
  return (
    <div className="space-y-4">
      {canEdit && (
        <div className="space-y-4 border border-line p-4">
          <div>
            <label className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-[0.16em] text-muted" htmlFor="gn">Grup adı</label>
            <div className="flex gap-2">
              <input id="gn" className="input bg-bg" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
              <button className="btn-hero bg-brand py-2.5 text-black disabled:opacity-40" disabled={name.trim().length < 2 || name.trim() === group.name} onClick={() => store.updateGroup(group.id, { name: name.trim() })}>
                Kaydet
              </button>
            </div>
          </div>
          <label className="flex items-start gap-2.5 text-sm">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--color-brand)]" checked={group.isPublic} onChange={(e) => store.updateGroup(group.id, { isPublic: e.target.checked })} />
            <span>
              Maçlar herkese açık
              <span className="block text-xs text-muted">Açıkken maçlar ana sayfada herkese görünür. Katılmak yine davet kodu ister.</span>
            </span>
          </label>
        </div>
      )}

      <div className="space-y-1 border border-line p-2">
        {onlyAdmin ? (
          <p className="px-2 py-2 text-xs text-muted">Gruptaki tek yöneticisin. Ayrılmadan önce Üyeler sekmesinden başka birini yönetici yap.</p>
        ) : (
          <ConfirmButton
            className="w-full px-2 py-2 text-left text-sm hover:bg-surface-2"
            question="Gruptan ayrılacaksın. Geçmiş maçların ve oyların korunur."
            onConfirm={() => {
              store.removeMember(group.id, me)
              nav('/gruplarim', { replace: true })
            }}
          >
            Gruptan ayrıl
          </ConfirmButton>
        )}
        {canEdit && (
          <ConfirmButton
            danger
            className="w-full px-2 py-2 text-left text-sm text-red-500 hover:bg-red-500/10"
            question="Grup, tüm maçları ve oyları kalıcı olarak silinecek. Emin misin?"
            onConfirm={() => {
              store.deleteGroup(group.id)
              nav('/gruplarim', { replace: true })
            }}
          >
            Grubu sil
          </ConfirmButton>
        )}
      </div>
    </div>
  )
}
