import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useGroupAccess, useStore } from '../store/StoreContext'
import MatchRow from '../components/MatchRow'
import { Avatar, ConfirmButton, EmptyState, Icon, PageHeader, Sheet, Tabs } from '../components/ui'
import { positionText } from '../lib/constants'
import JoinRequests from '../components/JoinRequests'
import GroupRanking from '../components/GroupRanking'
import CoverPicker from '../components/CoverPicker'
import { playerSummary } from '../lib/stats'
import { fmtGeneral, formatDayHeader, ratingColor } from '../lib/utils'
import { membersOf } from '../lib/groups'
import { newRoomId } from '../lib/arena/net'
import { REMOTE } from '../lib/supabase'
import type { AppData, Group, Match, Player } from '../types'

type Tab = 'maclar' | 'siralama'

export default function GroupPage() {
  const { id } = useParams()
  const { data } = useStore()
  const nav = useNavigate()
  const { group, isMember, canEdit } = useGroupAccess(id)
  const [params, setParams] = useSearchParams()
  const requested = params.get('sekme')
  const tabs: { id: Tab; label: string }[] = [
    { id: 'maclar', label: 'Maçlar' },
    ...(isMember ? [{ id: 'siralama' as const, label: 'Sıralama' }] : []),
  ]
  const tab: Tab = tabs.some((t) => t.id === requested) ? (requested as Tab) : 'maclar'
  const setTab = (t: Tab) => setParams(t === 'maclar' ? {} : { sekme: t }, { replace: true })
  // Eski linkler (?sekme=uyeler / ayarlar) yönetim panelini açar
  const [panel, setPanel] = useState(isMember && (requested === 'uyeler' || requested === 'ayarlar' || requested === 'yonetim'))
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
      {/* Başlık kapak fotoğrafının üstünde; kapak yoksa çim desenli yeşil zemin */}
      <div
        className="relative flex min-h-48 items-end overflow-hidden bg-cover bg-center text-white sm:min-h-56 lg:mt-2 lg:aspect-[4/1] lg:rounded-2xl"
        style={
          group.coverUrl
            ? { backgroundImage: `url(${group.coverUrl})` }
            : { backgroundImage: 'repeating-linear-gradient(90deg, #15803d 0 48px, #16a34a 48px 96px)' }
        }
      >
        <div className="absolute inset-0 bg-gradient-to-b from-slate-900/15 via-slate-900/35 to-slate-900/80" aria-hidden />
        <button
          onClick={() => nav(-1)}
          className="absolute left-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-black/30 backdrop-blur hover:bg-black/45"
          aria-label="Geri"
        >
          <Icon name="back" />
        </button>
        <div className="relative flex w-full items-center gap-3 px-4 pb-3.5 pt-14">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-extrabold leading-tight drop-shadow">{group.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-white/85">{group.memberIds.length} üye</span>
              <span className="rounded-full bg-white/20 px-2 py-0.5 font-semibold backdrop-blur">{group.isPublic ? 'Herkese açık' : 'Özel'}</span>
              {canEdit && <span className="rounded-full bg-amber-400/90 px-2 py-0.5 font-semibold text-amber-950">Yöneticisin</span>}
              {group.demo && <span className="rounded-full bg-white/20 px-2 py-0.5 font-semibold">Örnek grup</span>}
            </div>
          </div>
          {isMember && REMOTE && !group.demo && (
            <button
              onClick={() => nav(`/arena/${newRoomId()}?grup=${group.id}`, { state: { host: true } })}
              className="flex shrink-0 items-center gap-2 rounded-xl bg-white/20 px-3 py-2 text-sm font-semibold backdrop-blur hover:bg-white/30"
              title="Grup arkadaşlarınla tarayıcıda mini maç oyna"
            >
              <Icon name="ball" size={16} />
              <span className="hidden sm:inline">Mini maç</span>
            </button>
          )}
          {isMember && !group.demo && (
            <button
              onClick={copyInvite}
              className="flex shrink-0 items-center gap-2 rounded-xl bg-white/20 px-3 py-2 text-sm font-semibold backdrop-blur hover:bg-white/30"
              title={`Davet kodu: ${group.inviteCode}`}
            >
              <Icon name={copied ? 'check' : 'link'} size={16} />
              <span className="hidden sm:inline">{copied ? 'Kopyalandı' : 'Davet et'}</span>
            </button>
          )}
          {isMember && (
            <button
              onClick={() => setPanel(true)}
              className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/25 bg-black/30 backdrop-blur hover:bg-black/45"
              aria-label={pendingRequests ? `Grup yönetimi, ${pendingRequests} katılma isteği` : 'Grup yönetimi'}
              title="Üyeler, davet ve ayarlar"
            >
              <Icon name="settings" size={18} />
              {pendingRequests > 0 && (
                <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-amber-500 px-1 text-[10px] font-extrabold text-white">{pendingRequests}</span>
              )}
            </button>
          )}
        </div>
      </div>
      {!isMember && !group.demo && (
        <p className="px-4 pt-3 text-xs text-muted lg:px-0">
          {myRequest ? 'Katılma isteğin yöneticinin onayını bekliyor.' : 'Bu gruba katılmak için yöneticisinden davet kodu ya da linki iste.'}
        </p>
      )}

      {tabs.length > 1 && <Tabs<Tab> value={tab} onChange={setTab} tabs={tabs} />}
      <div className="p-4 lg:px-0">
        {tab === 'maclar' && <MatchesTab group={group} canEdit={canEdit} data={data} />}
        {tab === 'siralama' && <GroupRanking group={group} />}
      </div>

      {panel && <ManagePanel group={group} canEdit={canEdit} onClose={() => setPanel(false)} />}
    </div>
  )
}

// Site # tabanlı yönlendirme kullanıyor: .../#/katil/<kod>
const inviteLink = (group: Group) => `${window.location.origin}${window.location.pathname}#/katil/${group.inviteCode}`

/** Sağdan açılan grup yönetimi: davet, katılma istekleri, üyeler, ayarlar */
function ManagePanel({ group, canEdit, onClose }: { group: Group; canEdit: boolean; onClose: () => void }) {
  const store = useStore()
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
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
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal aria-label="Grup yönetimi">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative flex h-full w-full max-w-md flex-col border-l border-line bg-bg shadow-2xl">
        <div className="flex items-center justify-between border-b border-line bg-surface px-5 py-4 pt-[max(1rem,env(safe-area-inset-top))]">
          <h2 className="font-bold">Grup yönetimi</h2>
          <button onClick={onClose} className="rounded-full p-1.5 hover:bg-surface-2" aria-label="Kapat">
            <Icon name="close" />
          </button>
        </div>
        <div className="flex-1 space-y-6 overflow-y-auto p-4 pb-[max(2rem,env(safe-area-inset-bottom))]">
          {canEdit && !group.demo && (
            <section>
              <div className="section-title">Kapak fotoğrafı</div>
              <CoverPicker group={group} />
            </section>
          )}
          {!group.demo && (
            <section>
              <div className="section-title">Davet</div>
              <div className="card flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-semibold text-muted">DAVET KODU</div>
                  <div className="font-mono text-xl font-extrabold tracking-[0.25em]">{group.inviteCode}</div>
                </div>
                <button onClick={copy} className="btn-primary py-2">
                  <Icon name={copied ? 'check' : 'link'} size={16} /> {copied ? 'Kopyalandı' : 'Linki kopyala'}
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
          <section>
            <div className="section-title">Üyeler · {group.memberIds.length}</div>
            <MembersTab group={group} canEdit={canEdit} />
          </section>
          {!group.demo && (
            <section>
              <div className="section-title">Ayarlar</div>
              <SettingsTab group={group} canEdit={canEdit} />
            </section>
          )}
        </div>
      </div>
    </div>
  )
}

function MatchesTab({ group, canEdit, data }: { group: Group; canEdit: boolean; data: AppData }) {
  const [view, setView] = useState<'upcoming' | 'finished'>('upcoming')
  const matches = data.matches.filter((m) => m.groupId === group.id)
  const key = (m: Match) => m.date + m.time
  const upcoming = matches.filter((m) => m.status === 'planned').sort((a, b) => (key(a) < key(b) ? -1 : 1))
  const finished = matches.filter((m) => m.status === 'finished').sort((a, b) => (key(a) < key(b) ? 1 : -1))
  const list = view === 'upcoming' ? upcoming : finished
  const tab = (id: 'upcoming' | 'finished', label: string, n: number) => (
    <button
      type="button"
      onClick={() => setView(id)}
      aria-pressed={view === id}
      className={`flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold ${view === id ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'}`}
    >
      {label}
      <span className={`rounded-full px-1.5 text-[11px] ${view === id ? 'bg-brand/10 text-brand' : 'bg-surface text-muted'}`}>{n}</span>
    </button>
  )
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex gap-1 rounded-xl bg-surface-2 p-1" role="group" aria-label="Maçlar">
          {tab('upcoming', 'Yaklaşan', upcoming.length)}
          {tab('finished', 'Biten', finished.length)}
        </div>
        {canEdit && (
          <Link to={`/mac/yeni?grup=${group.id}`} className="btn-primary">
            <Icon name="plus" size={18} /> Maç oluştur
          </Link>
        )}
      </div>
      {list.length === 0 ? (
        <EmptyState
          title={view === 'upcoming' ? 'Yaklaşan maç yok' : 'Henüz biten maç yok'}
          text={view === 'upcoming' ? (canEdit ? 'Yeni maç oluştur, üyeler katılımlarını bildirsin.' : 'Yönetici maç oluşturunca burada görünecek.') : 'Maçlar bitince sonuçlar ve ratingler burada listelenir.'}
        />
      ) : (
        <div className="card divide-y divide-line overflow-hidden">
          {list.map((m) => (
            <div key={m.id}>
              <div className="px-4 pt-2 text-[11px] font-semibold capitalize text-muted">{formatDayHeader(m.date)}</div>
              <MatchRow match={m} votes={data.votes} currentUserId={data.currentUserId} />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function MembersTab({ group, canEdit }: { group: Group; canEdit: boolean }) {
  const store = useStore()
  const { data } = store
  const members = membersOf(data, group)
  const [selected, setSelected] = useState<Player | null>(null)
  const hasAccount = (pid: string) => data.accounts.some((a) => a.playerId === pid)
  const me = data.currentUserId
  return (
    <div className="space-y-3">
      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <Link to={`/oyuncu/yeni?grup=${group.id}`} className="btn-ghost">
            <Icon name="plus" size={16} /> Hesapsız oyuncu ekle
          </Link>
          <p className="basis-full text-xs text-muted">
            Arkadaşların davet linkiyle kendi hesaplarıyla katılma isteği gönderir, sen onaylarsın. Hesabı olmayanları buradan ekleyip kadroya koyabilirsin; maçlarda oy alırlar. Sonradan hesap açıp katılmak istediklerinde, isteği onaylarken hesapsız kayıtla birleştirebilirsin, ratingleri hesaplarına geçer.
          </p>
        </div>
      )}
      <div className="card divide-y divide-line overflow-hidden">
        {members.map((p) => {
          const admin = group.adminIds.includes(p.id)
          const s = playerSummary(data, p)
          return (
            <div key={p.id} className="flex items-center gap-3 px-4 py-2.5">
              <Link to={`/oyuncu/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                <Avatar player={p} size={36} />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 truncate text-sm font-semibold">
                    {p.name}
                    {p.id === me && <span className="text-[11px] font-semibold text-brand">(sen)</span>}
                  </div>
                  <div className="flex flex-wrap gap-1 text-[11px] text-muted">
                    {positionText(p)}
                    {admin && <span className="rounded bg-amber-100 px-1 font-semibold text-amber-800">Yönetici</span>}
                    {!hasAccount(p.id) && !group.demo && <span className="rounded bg-surface-2 px-1 font-semibold">Hesapsız</span>}
                  </div>
                </div>
              </Link>
              <span className="text-sm font-extrabold tabular-nums" style={{ color: ratingColor(s.general) }} title="Genel rating">{fmtGeneral(s.general)}</span>
              {canEdit && p.id !== me && (
                <button onClick={() => setSelected(p)} className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-ink" aria-label={`${p.name} için işlemler`}>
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
              <button className="w-full rounded-xl px-3 py-3 text-left text-sm hover:bg-surface-2" onClick={() => { store.setAdmin(group.id, selected.id, false); setSelected(null) }}>
                Yöneticilikten çıkar
              </button>
            ) : (
              hasAccount(selected.id) && (
                <button className="w-full rounded-xl px-3 py-3 text-left text-sm hover:bg-surface-2" onClick={() => { store.setAdmin(group.id, selected.id, true); setSelected(null) }}>
                  Yönetici yap
                </button>
              )
            )}
            {!hasAccount(selected.id) && (
              <Link to={`/oyuncu/${selected.id}/duzenle`} className="block w-full rounded-xl px-3 py-3 text-left text-sm hover:bg-surface-2">
                Profili düzenle
              </Link>
            )}
            <div className="p-1">
              <ConfirmButton
                danger
                className="w-full rounded-xl px-2 py-2 text-left text-sm text-red-600 hover:bg-red-50"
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
    <div className="space-y-4 lg:max-w-xl">
      {canEdit && (
        <div className="card space-y-4 p-4">
          <div>
            <label className="label" htmlFor="gn">Grup adı</label>
            <div className="flex gap-2">
              <input id="gn" className="input" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
              <button className="btn-primary" disabled={name.trim().length < 2 || name.trim() === group.name} onClick={() => store.updateGroup(group.id, { name: name.trim() })}>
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

      <div className="card space-y-2 p-3">
        {onlyAdmin ? (
          <p className="px-1 py-2 text-xs text-muted">Gruptaki tek yöneticisin. Ayrılmadan önce Üyeler sekmesinden başka birini yönetici yap.</p>
        ) : (
          <ConfirmButton
            className="w-full rounded-lg px-2 py-2 text-left text-sm hover:bg-surface-2"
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
            className="w-full rounded-lg px-2 py-2 text-left text-sm text-red-600 hover:bg-red-50"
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
