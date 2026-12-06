import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../store/StoreContext'
import { positionText } from '../lib/constants'
import type { Group, JoinRequest } from '../types'
import { Avatar, Icon } from './ui'

/** Yönetici için: gruba katılma istekleri. Onaylarken kişi gruptaki hesapsız bir oyuncuyla birleştirilebilir. */
export default function JoinRequests({ group }: { group: Group }) {
  const { data } = useStore()
  const requests = data.joinRequests.filter((r) => r.groupId === group.id)
  if (!requests.length) return null
  // Gruptaki hesapsız üyeler (birleştirme adayları)
  const guests = data.players.filter((p) => group.memberIds.includes(p.id) && !data.accounts.some((a) => a.playerId === p.id))
  return (
    <div className="card mt-3 space-y-3 border-amber-500/60 p-4">
      <div className="flex items-center gap-2 font-bold">
        <Icon name="users" size={18} className="text-amber-500" /> Katılma istekleri ({requests.length})
      </div>
      <div className="space-y-3">
        {requests.map((r) => (
          <RequestRow key={r.playerId} req={r} group={group} guests={guests.map((g) => ({ id: g.id, name: g.name }))} />
        ))}
      </div>
    </div>
  )
}

function RequestRow({ req, group, guests }: { req: JoinRequest; group: Group; guests: { id: string; name: string }[] }) {
  const store = useStore()
  const p = store.data.players.find((x) => x.id === req.playerId)
  const suggested = req.claimPlayerId && guests.some((g) => g.id === req.claimPlayerId) ? req.claimPlayerId : ''
  const [merge, setMerge] = useState<string>(suggested)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const target = guests.find((g) => g.id === merge)

  const approve = async () => {
    setBusy(true)
    setError(null)
    const err = await store.approveJoinRequest(group.id, req.playerId, merge || null)
    setBusy(false)
    if (err) setError(err)
  }

  return (
    <div className="space-y-2 rounded-xl border border-line p-3">
      <Link to={`/oyuncu/${req.playerId}`} className="flex items-center gap-3">
        <Avatar player={p} size={36} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{p?.name ?? 'Oyuncu'}</div>
          <div className="text-[11px] text-muted">{p && positionText(p)}</div>
        </div>
      </Link>
      {suggested && (
        <p className="rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-400">
          “Gruptaki <b>{guests.find((g) => g.id === suggested)?.name}</b> kaydı benim” diyor.
        </p>
      )}
      {guests.length > 0 && (
        <label className="block text-xs font-semibold text-muted">
          Onaylarken
          <select value={merge} onChange={(e) => setMerge(e.target.value)} className="input mt-1 w-full text-sm font-normal text-ink">
            <option value="">Yeni üye olarak ekle</option>
            {guests.map((g) => (
              <option key={g.id} value={g.id}>
                Hesapsız “{g.name}” ile birleştir
              </option>
            ))}
          </select>
        </label>
      )}
      {target && (
        <p className="text-[11px] leading-relaxed text-muted">
          “{target.name}” kaydı ile bu kullanıcı tek oyuncu olur. İki taraftaki maçlar, oylar ve diğer grup üyelikleri silinmez, hepsi birleşir ve kartı birlikte etkiler. Ad, numara ve mevki kullanıcının kendi profilinden alınır. Bu işlem geri alınamaz.
        </p>
      )}
      {error && <p className="text-xs font-medium text-red-500">{error}</p>}
      <div className="flex gap-2">
        <button className="btn-ghost flex-1 py-2 text-sm" disabled={busy} onClick={() => store.rejectJoinRequest(group.id, req.playerId)}>
          Reddet
        </button>
        <button className="btn-primary flex-[2] py-2 text-sm" disabled={busy} onClick={approve}>
          <Icon name="check" size={16} /> {busy ? 'Onaylanıyor…' : target ? 'Onayla ve birleştir' : 'Onayla'}
        </button>
      </div>
    </div>
  )
}
