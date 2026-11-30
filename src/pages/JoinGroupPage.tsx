import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../store/StoreContext'
import { EmptyState, Icon, PageHeader } from '../components/ui'
import { normalizeCode } from '../lib/groups'

type Preview = { id: string; name: string; members: number; admins: string[]; guests: { id: string; name: string }[] }

/** Davet linki (/katil/<kod>): grubu gösterir, katılma isteği gönderilir; yönetici onaylar */
export default function JoinGroupPage() {
  const { kod = '' } = useParams()
  const store = useStore()
  const { data } = store
  const nav = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // "Gruptaki hesapsız kayıt benim" önerisi
  const [claim, setClaim] = useState('')
  const code = normalizeCode(kod)
  // undefined = yükleniyor, null = bulunamadı
  const [group, setGroup] = useState<Preview | null | undefined>(undefined)
  const { previewInvite } = store
  useEffect(() => {
    let alive = true
    void previewInvite(code).then((g) => alive && setGroup(g))
    return () => {
      alive = false
    }
  }, [code, previewInvite])
  const me = data.currentUserId
  const myRequest = group ? data.joinRequests.find((r) => r.groupId === group.id && r.playerId === me) : undefined

  if (group === undefined) return <div className="p-8 text-center text-sm text-muted">Davet yükleniyor…</div>
  if (group && me && data.groups.find((g) => g.id === group.id)?.memberIds.includes(me)) return <Navigate to={`/grup/${group.id}`} replace />

  if (!group)
    return (
      <div className="p-4">
        <PageHeader title="Davet" />
        <EmptyState
          title="Davet geçersiz"
          text="Bu davet kodu bulunamadı ya da yenilenmiş olabilir. Grup yöneticisinden yeni link iste."
          action={<Link to="/gruplarim" className="btn-ghost">Gruplarım</Link>}
        />
      </div>
    )

  const join = async () => {
    setBusy(true)
    const r = await store.joinGroupByCode(code, claim || null)
    setBusy(false)
    if (!r.ok) setError(r.error)
    else if (!r.pending) nav(`/grup/${r.groupId}`, { replace: true })
  }

  return (
    <div className="p-4">
      <PageHeader title="Gruba davet" />
      <div className="card mx-auto max-w-md space-y-4 p-6 text-center">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-brand text-3xl font-extrabold text-white">
          {group.name[0]?.toLocaleUpperCase('tr')}
        </span>
        <div>
          <div className="text-xl font-extrabold">{group.name}</div>
          <div className="mt-1 text-sm text-muted">
            {group.members} üye{group.admins.length > 0 && ` · Yönetici: ${group.admins.slice(0, 2).join(', ')}`}
          </div>
        </div>
        {!me ? (
          <>
            <p className="text-sm text-muted">Katılma isteği göndermek için önce giriş yap ya da hesap aç.</p>
            <Link to="/giris" state={{ from: `/katil/${code}` }} className="btn-primary w-full py-3">Giriş yap</Link>
          </>
        ) : myRequest ? (
          <div className="space-y-3">
            <div className="flex items-center justify-center gap-2 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900">
              <Icon name="clock" size={18} /> İsteğin gönderildi, yöneticinin onayını bekliyor
            </div>
            {myRequest.claimPlayerId && (
              <p className="text-xs text-muted">“{group.guests.find((g) => g.id === myRequest.claimPlayerId)?.name ?? 'Seçtiğin kayıt'}” kaydının sen olduğunu belirttin. Yönetici onaylarsa o kaydın maçları ve ratingi hesabına geçer.</p>
            )}
            <button className="text-xs font-semibold text-muted hover:text-ink" onClick={() => store.rejectJoinRequest(group.id, me)}>
              İsteği geri çek
            </button>
          </div>
        ) : (
          <>
            <p className="text-sm text-muted">Katılma isteğin grup yöneticisine gider. Onaylanınca maçlara katılımını bildirebilir, kadroya girebilir ve maç sonrası oylamaya katılabilirsin.</p>
            {group.guests.length > 0 && (
              <label className="block text-left">
                <span className="label">Grupta senin adına hesapsız bir kayıt var mı?</span>
                <select className="input" value={claim} onChange={(e) => setClaim(e.target.value)}>
                  <option value="">Hayır, yeni üyeyim</option>
                  {group.guests.map((g) => (
                    <option key={g.id} value={g.id}>
                      Evet, “{g.name}” benim
                    </option>
                  ))}
                </select>
                <span className="mt-1 block text-[11px] text-muted">Yönetici seni o kayıtla birleştirirse oynadığın maçlar ve ratingin hesabına geçer.</span>
              </label>
            )}
            {error && <p className="text-sm font-medium text-red-600">{error}</p>}
            <button onClick={join} disabled={busy} className="btn-primary w-full py-3">
              <Icon name="users" size={18} /> {busy ? 'Gönderiliyor…' : 'Katılma isteği gönder'}
            </button>
          </>
        )}
      </div>
    </div>
  )
}
