import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useGroupAccess, usePlayerMap, useStore } from '../store/StoreContext'
import StadiumPitch, { toStadiumPercent, type StadiumFigure } from '../components/StadiumPitch'
import Pitch, { toPitchPercent } from '../components/Pitch'
import ShareBar from '../components/ShareBar'
import { Avatar, ConfirmButton, EmptyState, Icon, PageHeader, Sheet } from '../components/ui'
import { FORMATIONS, formationLabel, positionText } from '../lib/constants'
import { BONUS } from '../lib/bonus'
import { balanceTeams, generalRating, isRevealed, matchMvp, matchRatings, participants, playerSummary, votingExpired, votingProgress } from '../lib/stats'
import { fmtGeneral, fmtMatch, formatDayHeader, formatDeadline, initials, ratingColor, timeLeft } from '../lib/utils'
import { GoalApproval, GoalClaimCard } from '../components/GoalReport'
import { shareMissing } from '../components/home/NextMatchCard'
import { attendanceInfo } from '../lib/home'
import type { Match, TeamSide } from '../types'

export default function MatchPage() {
  const { id } = useParams()
  const store = useStore()
  const { data } = store
  const match = data.matches.find((m) => m.id === id)
  const { group, canEdit, isMember } = useGroupAccess(match?.groupId)
  const [editOpen, setEditOpen] = useState(false)
  const [votersOpen, setVotersOpen] = useState(false)
  const [goalEdit, setGoalEdit] = useState(!!match?.goalsPending)
  const nav = useNavigate()

  if (!match)
    return (
      <div className="p-4">
        <PageHeader title="Maç" />
        <EmptyState title="Maç bulunamadı" action={<Link to="/" className="btn-ghost">Maçlara dön</Link>} />
      </div>
    )

  const finished = match.status === 'finished'
  const prog = votingProgress(match, data.votes, data.currentUserId)
  const showAttendanceBar = !finished && isMember && !!data.currentUserId
  return (
    <div>
      {/* İki satırlı başlık (tasarım S1B): üstte grup · tarih · saha, altta takımlar */}
      <header className="flex flex-wrap items-end gap-x-4 gap-y-3 border-b border-white/10 px-4 pb-4 pt-4 lg:px-0">
        <button onClick={() => nav(-1)} className="grid h-10 w-10 shrink-0 place-items-center border border-white/20 hover:border-white/40" aria-label="Geri">
          <Icon name="back" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[10px] font-extrabold uppercase tracking-[0.16em] text-muted">
            {group &&
              (isMember ? (
                <Link to={`/grup/${group.id}`} className="text-brand hover:brightness-110">{group.name}</Link>
              ) : (
                group.name
              ))}
            {' · '}
            {finished ? `Maç sonu · ${formatDayHeader(match.date)}` : `${formatDayHeader(match.date)} · ${match.time}`}
            {match.venue && ` · ${match.venue}`}
          </div>
          <h1 className="mt-2 font-display text-[clamp(26px,5vw,40px)]">
            <span style={{ color: visible(match.teamA.color) }}>{match.teamA.name.toLocaleUpperCase('tr')}</span>{' '}
            <span className="text-[0.6em] text-white/35">vs</span> {match.teamB.name.toLocaleUpperCase('tr')}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          {finished && prog.total > 0 && (
            <button className={btnGhost} onClick={() => setVotersOpen(true)} title="Oylamaya kim katıldı">
              <Icon name="vote" size={15} /> Oylama {prog.done}/{prog.total}
            </button>
          )}
          {canEdit && (
            <button className={btnGreen} onClick={() => setEditOpen(true)}>
              <Icon name="edit" size={15} /> Düzenle
            </button>
          )}
        </div>
      </header>
      {/* Telefon, maç sonu: önce maçın oyuncusu ve senin ratingin ya da oy çağrısı (tasarım MS-B) */}
      {finished && <PostHighlights match={match} />}
      <div className={`px-4 lg:px-0 ${showAttendanceBar ? 'pb-36 lg:pb-0' : ''}`}>
        <LineupTab
          match={match}
          asideTop={finished ? <PostAside match={match} goalEdit={goalEdit} setGoalEdit={setGoalEdit} /> : <PreAside match={match} />}
          pitchFooter={
            finished && canEdit ? (
              <>
                {!goalEdit && (
                  <button
                    className="on-media flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-bold text-white hover:bg-white/20"
                    onClick={() => {
                      setGoalEdit(true)
                      window.setTimeout(() => document.getElementById('gol-onayi')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
                    }}
                  >
                    <Icon name="edit" size={16} /> Gol ve asistleri düzenle
                  </button>
                )}
                <Link to={`/mac/${match.id}/sonuc`} className="on-media flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-bold text-white hover:bg-white/20">
                  <Icon name="edit" size={16} /> Skoru düzenle
                </Link>
              </>
            ) : undefined
          }
          asideBottom={finished ? <RatingsTab match={match} /> : null}
        />
      </div>
      {/* Telefon, maç önü: alta yapışık katılım çubuğu (tasarım MO-B) */}
      {showAttendanceBar && <AttendanceBar match={match} />}
      <Sheet open={votersOpen} onClose={() => setVotersOpen(false)} title="Oylamaya katılım">
        <VotersList match={match} voterIds={prog.voterIds} closed={isRevealed(match, data.votes)} />
      </Sheet>
      <Sheet open={editOpen} onClose={() => setEditOpen(false)} title="Maçı düzenle">
        <InfoEdit match={match} />
      </Sheet>
    </div>
  )
}

/** Maç önü sağ sütun: katılım ve (yöneticiye) maçı bitirme */
function PreAside({ match }: { match: Match }) {
  const { canEdit } = useGroupAccess(match.groupId)
  return (
    <div className="space-y-3">
      <Attendance match={match} />
      {canEdit && (
        <Link to={`/mac/${match.id}/sonuc`} className={`${btnGreen} w-full`}>
          Maçı bitir · skoru gir
        </Link>
      )}
    </div>
  )
}

/** Maç sonu sağ sütun: gol/asist bildirimi ve onayı, skoru düzenleme */
function PostAside({ match, goalEdit, setGoalEdit }: { match: Match; goalEdit: boolean; setGoalEdit: (open: boolean) => void }) {
  return (
    <div id="gol-onayi" className="space-y-4 empty:hidden">
      {match.goalsPending && match.goals.length > 0 && (
        <p className="border-l-2 border-amber-500 bg-surface-2 p-3 text-xs text-muted">Golcüler ve asistler, oyuncuların bildirimi ve yönetici onayından sonra sahada görünecek.</p>
      )}
      <GoalPanels match={match} open={goalEdit} onOpenChange={setGoalEdit} />
    </div>
  )
}

/** Maç sonu gol / asist: oyuncunun kendi bildirimi ve yöneticinin onayı */
function GoalPanels({ match, open, onOpenChange }: { match: Match; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { canEdit } = useGroupAccess(match.groupId)
  if (match.status !== 'finished') return null
  return (
    <>
      <GoalClaimCard match={match} />
      {canEdit && <GoalApproval key={match.goalsPending ? 'bekliyor' : 'onayli'} match={match} open={open} onOpenChange={onOpenChange} />}
    </>
  )
}

function Attendance({ match }: { match: Match }) {
  const store = useStore()
  const players = usePlayerMap()
  const { isMember, me } = useGroupAccess(match.groupId)
  const att = match.attendance ?? {}
  const yes = Object.keys(att).filter((id) => att[id] === 'yes')
  const no = Object.keys(att).filter((id) => att[id] === 'no')
  const mine = me ? att[me] : undefined
  const need = match.playersPerSide * 2
  return (
    <div>
      <BigTitle title="Katılım" right={<span className={`font-display text-2xl ${yes.length >= need ? 'text-brand' : 'text-amber-500'}`}>{yes.length}/{need}</span>} />
      {yes.map((id) => (
        <div key={id} className="flex items-center gap-2.5 border-b border-white/6 py-2 text-[13px]">
          <Avatar player={players.get(id)} size={28} />
          <span className="flex-1 truncate">{players.get(id)?.name ?? '?'}</span>
          <span className="text-[10px] font-extrabold tracking-[0.12em] text-brand">GELİYOR</span>
        </div>
      ))}
      {no.length > 0 && <p className="pt-2 text-xs text-muted">{no.length} kişi gelmiyor</p>}
      {isMember && me && (
        <div className="mt-3 grid grid-cols-2 gap-1.5">
          <button onClick={() => store.setAttendance(match.id, me, mine === 'yes' ? null : 'yes')} className={mine === 'yes' ? btnGreen : btnGhost}>
            {mine === 'yes' ? '✓ Geliyorum' : 'Geliyorum'}
          </button>
          <button
            onClick={() => store.setAttendance(match.id, me, mine === 'no' ? null : 'no')}
            className={mine === 'no' ? 'btn-hero on-media bg-red-600 text-white' : btnGhost}
          >
            {mine === 'no' ? '✕ Gelmiyorum' : 'Gelmiyorum'}
          </button>
        </div>
      )}
    </div>
  )
}

const btnGhost =
  'btn-hero border border-white/20 py-2.5 hover:border-brand hover:text-brand disabled:opacity-40'
const btnGreen = 'btn-hero bg-brand py-2.5 text-black hover:brightness-110 disabled:opacity-40'

/** Koyu zeminde okunmayacak kadar koyu takım rengi yerine beyaz */
const visible = (c: string) => (c === '#111827' ? '#f4f4f5' : c)

/** Kenarlıksız bölüm başlığı (tasarım S6C) */
function BigTitle({ title, right }: { title: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-white/15 pb-2.5">
      <h2 className="font-display text-2xl">{typeof title === 'string' ? title.toLocaleUpperCase('tr') : title}</h2>
      {right}
    </div>
  )
}

const FIGURE_KEY = 'halisaha:mac-figur'

/** Sahadaki görünüm: stadyumda fotoğraf ya da kart, ya da düz sahada kart + isim (tasarım S1) */
type Figure = StadiumFigure | 'flat'
const FIGURES: { id: Figure; label: string }[] = [
  { id: 'photo', label: 'Fotoğraf' },
  { id: 'card', label: 'Kart' },
  { id: 'tile', label: 'Kart + isim' },
  { id: 'flat', label: 'Düz saha' },
]

/** Sahadaki oyuncu görünümü: kişiye özel, bu tarayıcıda hatırlanır */
function useFigure() {
  const [figure, setFigure] = useState<Figure>(() => {
    try {
      const v = localStorage.getItem(FIGURE_KEY)
      return v === 'card' || v === 'tile' || v === 'flat' ? v : 'photo'
    } catch {
      return 'photo'
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(FIGURE_KEY, figure)
    } catch {
      /* yoksay */
    }
  }, [figure])
  return [figure, setFigure] as const
}

/**
 * Maç sayfasının gövdesi: üstte tam genişlikte stadyum sahası (sürükle-bırak kadro), altında kartlar:
 * `asideTop`, kadro ayarları ve kadroda olmayanlar (yönetici, maç önü), `asideBottom`.
 * Masaüstünde kartlar iki sütun, telefonda alt alta.
 */
function LineupTab({ match, asideTop, asideBottom, pitchFooter }: { match: Match; asideTop?: ReactNode; asideBottom?: ReactNode; pitchFooter?: ReactNode }) {
  const store = useStore()
  const { data } = store
  const players = usePlayerMap()
  const [picker, setPicker] = useState<{ side: TeamSide; index: number } | null>(null)
  const [balanceOpen, setBalanceOpen] = useState(false)
  const pitchRef = useRef<HTMLDivElement>(null)
  const [benchDrag, setBenchDrag] = useState<{ playerId: string; x: number; y: number; over: boolean } | null>(null)
  const { group, canEdit } = useGroupAccess(match.groupId)
  const editable = match.status === 'planned' && canEdit
  const members = data.players.filter((p) => group?.memberIds.includes(p.id))
  const hasCustom = [...(match.teamA.positions ?? []), ...(match.teamB.positions ?? [])].some(Boolean)
  const revealed = isRevealed(match, data.votes)
  const ratings = matchRatings(match, data.votes)
  const mvp = matchMvp(match, data.votes)
  const goalsBy = useMemo(() => {
    const m = new Map<string, number>()
    if (match.goalsPending) return m // onaydan önce golcüler gizli
    for (const g of match.goals) if (g.scorerId) m.set(g.scorerId, (m.get(g.scorerId) ?? 0) + 1)
    return m
  }, [match.goals, match.goalsPending])
  const assistsBy = useMemo(() => {
    const m = new Map<string, number>()
    if (match.goalsPending) return m
    for (const g of match.goals) if (g.assistId) m.set(g.assistId, (m.get(g.assistId) ?? 0) + 1)
    return m
  }, [match.goals, match.goalsPending])
  // Maç önü: formaların yanında genel rating
  const generals = useMemo(() => {
    const m = new Map<string, number>()
    if (match.status === 'finished') return m
    for (const id of participants(match)) m.set(id, generalRating(data, id).current)
    return m
  }, [data, match])
  // Kart görünümü için genel puan (0-99), maç önü ve sonu
  const cardValues = useMemo(() => {
    const m = new Map<string, number>()
    for (const id of participants(match)) m.set(id, Math.round(generalRating(data, id).current * 10))
    return m
  }, [data, match])
  const [figure, setFigure] = useFigure()
  const inMatch = new Set(participants(match))
  const bench = members.filter((p) => !inMatch.has(p.id)).sort((a, b) => a.name.localeCompare(b.name, 'tr'))
  const current = picker ? (picker.side === 'A' ? match.teamA : match.teamB).slots[picker.index] : null

  // --- Kadro listesinden sahaya sürükle-bırak ---
  const isOverPitch = (x: number, y: number) => {
    const r = pitchRef.current?.getBoundingClientRect()
    return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
  }
  const startBenchDrag = (e: React.PointerEvent, playerId: string) => {
    if (!editable) return
    const startX = e.clientX
    const startY = e.clientY
    let active = false
    const move = (ev: PointerEvent) => {
      if (!active && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 6) return
      active = true
      ev.preventDefault()
      setBenchDrag({ playerId, x: ev.clientX, y: ev.clientY, over: isOverPitch(ev.clientX, ev.clientY) })
    }
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      if (active && pitchRef.current && isOverPitch(ev.clientX, ev.clientY)) {
        store.dropOnPitch(match.id, playerId, figure === 'flat' ? toPitchPercent(pitchRef.current, ev.clientX, ev.clientY) : toStadiumPercent(pitchRef.current, ev.clientX, ev.clientY))
      }
      setBenchDrag(null)
    }
    const cancel = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      setBenchDrag(null)
    }
    window.addEventListener('pointermove', move, { passive: false })
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
  }

  const controls = editable && (
    <div className="space-y-3">
      <BigTitle title="Yönetici" right={<span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">Kadro ayarları</span>} />
      <div>
        <div className="label">Kişi sayısı (takım başı)</div>
        <div className="flex gap-0.5 overflow-x-auto">
          {Object.keys(FORMATIONS).map(Number).map((n) => (
            <button
              key={n}
              onClick={() => store.setPlayersPerSide(match.id, n)}
              className={`min-w-10 flex-1 py-2 text-sm font-bold ${match.playersPerSide === n ? 'bg-brand text-black' : 'bg-surface-2 hover:bg-line'}`}
            >
              {n}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {(['A', 'B'] as const).map((side) => {
          const team = side === 'A' ? match.teamA : match.teamB
          return (
            <div key={side}>
              <div className="label flex items-center gap-1.5">
                <span className="h-2 w-2 ring-1 ring-white/20" style={{ background: team.color }} /> {team.name} dizilişi
              </div>
              <select
                className="input py-2"
                value={team.formation.join(',')}
                onChange={(e) => store.setFormation(match.id, side, e.target.value.split(',').map(Number))}
              >
                {FORMATIONS[match.playersPerSide]!.map((f) => (
                  <option key={f.join(',')} value={f.join(',')}>
                    {formationLabel(f)}
                  </option>
                ))}
              </select>
            </div>
          )
        })}
      </div>
      <div className="flex gap-1.5">
        <button className={`${btnGhost} flex-1`} onClick={() => setBalanceOpen(true)}>
          <Icon name="shuffle" size={15} /> Dengeli takım kur
        </button>
        <button
          className={btnGhost}
          onClick={() => {
            const empty = Array<string | null>(match.playersPerSide).fill(null)
            store.setLineups(match.id, [...empty], [...empty])
          }}
        >
          Temizle
        </button>
      </div>
    </div>
  )

  const benchList = editable && bench.length > 0 && (
    <div>
      <BigTitle title="Yedekte" right={<span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">{bench.length} kişi · sahaya sürükle</span>} />
      <div className="flex flex-wrap gap-1.5 pt-3">
        {bench.map((p) => (
          <span
            key={p.id}
            onPointerDown={(e) => startBenchDrag(e, p.id)}
            className={`flex shrink-0 select-none items-center gap-1.5 border border-line py-0.5 pl-0.5 pr-2.5 text-xs font-medium ${
              editable ? 'cursor-grab touch-pan-x hover:border-brand active:cursor-grabbing' : ''
            } ${benchDrag?.playerId === p.id ? 'opacity-40' : ''}`}
          >
            <Avatar player={p} size={24} />
            {p.name}
            <span className="text-muted">{p.position}</span>
          </span>
        ))}
      </div>
    </div>
  )

  const hint = editable && (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center text-xs text-muted">
      <span>Dokun: ekle / değiştir · Sürükle: yerini değiştir · Orta sahayı geçen diğer takıma geçer</span>
      {hasCustom && (
        <button className="font-semibold text-brand" onClick={() => store.resetPositions(match.id)}>
          Dizilişe sıfırla
        </button>
      )}
    </div>
  )

  const pitch = figure === 'flat' ? (
    <div className="space-y-3">
      <Pitch
        match={match}
        players={players}
        editable={editable}
        pitchRef={pitchRef}
        highlight={!!benchDrag?.over}
        onSlotClick={(side, index) => setPicker({ side, index })}
        onMove={(side, index, pos) => store.moveOnPitch(match.id, side, index, pos)}
        ratings={revealed ? ratings : undefined}
        mvpId={revealed ? mvp?.playerId : null}
        goalsBy={goalsBy}
        assistsBy={assistsBy}
        display="tile"
      />
      {pitchFooter && <div className="on-media flex flex-wrap justify-center gap-2 bg-[#0b1530] p-3">{pitchFooter}</div>}
    </div>
  ) : (
    <StadiumPitch
      match={match}
      players={players}
      editable={editable}
      pitchRef={pitchRef}
      highlight={!!benchDrag?.over}
      onSlotClick={(side, index) => setPicker({ side, index })}
      onMove={(side, index, pos) => store.moveOnPitch(match.id, side, index, pos)}
      generals={generals}
      ratings={revealed ? ratings : undefined}
      mvpId={revealed ? mvp?.playerId : null}
      goalsBy={goalsBy}
      assistsBy={assistsBy}
      footer={pitchFooter}
      figure={figure}
      cardValues={cardValues}
    />
  )

  const dragged = benchDrag ? players.get(benchDrag.playerId) : undefined

  return (
    <>
      {/* Saha tam genişlikte; kartlar altında (masaüstünde iki sütun) */}
      <div className="space-y-4">
        <div className="space-y-2">
          {/* Oyuncu görünümü: fotoğraf ya da kart (tasarım S4A / S4D) */}
          <div className="flex justify-end">
            <div className="flex border border-white/20 text-[10px] font-extrabold uppercase tracking-[0.12em]" role="radiogroup" aria-label="Oyuncu görünümü">
              {FIGURES.map((f) => (
                <button key={f.id} role="radio" aria-checked={figure === f.id} onClick={() => setFigure(f.id)} className={`px-3 py-1.5 ${figure === f.id ? 'bg-brand text-black' : 'text-white/70 hover:text-white'}`}>
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          {pitch}
          {hint}
          <ShareBar match={match} ratings={revealed ? new Map([...ratings].map(([k, v]) => [k, v.rating])) : generals} />
        </div>
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <div className="min-w-0 space-y-4">
            {asideTop}
            {controls}
          </div>
          <div className="min-w-0 space-y-4 empty:hidden">
            {benchList}
          </div>
        </div>
        {asideBottom}
      </div>

      {/* Sürüklenen oyuncunun parmağı takip eden görüntüsü */}
      {benchDrag && dragged && (
        <div className="pointer-events-none fixed z-[60] -translate-x-1/2 -translate-y-1/2" style={{ left: benchDrag.x, top: benchDrag.y }}>
          <div className={`flex flex-col items-center gap-0.5 transition-transform ${benchDrag.over ? 'scale-110' : ''}`}>
            <span className="grid h-11 w-11 place-items-center rounded-full border-2 border-white bg-brand text-sm font-bold text-black shadow-xl">
              {dragged.number || initials(dragged.name)}
            </span>
            <span className="on-media rounded bg-black/70 px-1.5 text-[11px] font-semibold text-white">{dragged.name}</span>
          </div>
        </div>
      )}

      <Sheet open={!!picker} onClose={() => setPicker(null)} title="Oyuncu seç">
        {picker && (
          <div className="space-y-1">
            {current && (
              <button
                className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-red-500 hover:bg-surface-2"
                onClick={() => {
                  store.assignSlot(match.id, picker.side, picker.index, null)
                  setPicker(null)
                }}
              >
                <Icon name="close" /> Bu yeri boşalt ({players.get(current)?.name})
              </button>
            )}
            {members.length === 0 && (
              <EmptyState title="Grupta oyuncu yok" action={<Link to={`/oyuncu/yeni?grup=${match.groupId}`} className="btn-primary">Oyuncu ekle</Link>} />
            )}
            {[...members]
              .sort((a, b) => Number(inMatch.has(a.id)) - Number(inMatch.has(b.id)) || a.name.localeCompare(b.name, 'tr'))
              .map((p) => {
                const where = match.teamA.slots.includes(p.id) ? match.teamA.name : match.teamB.slots.includes(p.id) ? match.teamB.name : null
                const s = playerSummary(data, p)
                return (
                  <button
                    key={p.id}
                    disabled={p.id === current}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-surface-2 disabled:opacity-40"
                    onClick={() => {
                      store.assignSlot(match.id, picker.side, picker.index, p.id)
                      setPicker(null)
                    }}
                  >
                    <Avatar player={p} size={36} />
                    <div className="flex-1">
                      <div className="text-sm font-semibold">{p.name}</div>
                      <div className="text-xs text-muted">
                        {positionText(p)}
                        {where && <span className="text-amber-500"> · {where} kadrosunda (yer değiştirir)</span>}
                      </div>
                    </div>
                    <span className="text-xs font-bold text-muted">{fmtGeneral(s.general)}</span>
                  </button>
                )
              })}
          </div>
        )}
      </Sheet>

      <BalanceSheet match={match} open={balanceOpen} onClose={() => setBalanceOpen(false)} />
    </>
  )
}

function BalanceSheet({ match, open, onClose }: { match: Match; open: boolean; onClose: () => void }) {
  const store = useStore()
  const { data } = store
  const need = match.playersPerSide * 2
  const { group } = useGroupAccess(match.groupId)
  const members = data.players.filter((p) => group?.memberIds.includes(p.id))
  const coming = Object.keys(match.attendance ?? {}).filter((id) => match.attendance![id] === 'yes')
  const [selected, setSelected] = useState<Set<string>>(() => new Set(participants(match).length ? participants(match) : coming.slice(0, need)))
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else if (n.size < need) n.add(id)
      return n
    })
  return (
    <Sheet open={open} onClose={onClose} title={`Gelecekleri seç (${selected.size}/${need})`}>
      <p className="px-2 pb-3 text-xs text-muted">
        Seçilen oyuncular özellik puanlarına göre iki takıma dengeli dağıtılır. Kaleciler ilk sıraya yerleşir.
      </p>
      <div className="space-y-1">
        {members.map((p) => {
          const s = playerSummary(data, p)
          const on = selected.has(p.id)
          return (
            <button key={p.id} onClick={() => toggle(p.id)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left ${on ? 'bg-brand/10' : 'hover:bg-surface-2'}`}>
              <span className={`grid h-5 w-5 place-items-center rounded-md border ${on ? 'on-media border-brand bg-brand text-white' : 'border-line'}`}>
                {on && <Icon name="check" size={14} />}
              </span>
              <span className="flex-1 text-sm">
                {p.name}
                {coming.includes(p.id) && <span className="ml-1.5 text-[11px] font-semibold text-brand">geliyor</span>}
              </span>
              <span className="text-xs text-muted">{p.position}</span>
              <span className="w-7 text-right text-xs font-bold tabular-nums">{fmtGeneral(s.general)}</span>
            </button>
          )
        })}
      </div>
      <button
        className="btn-primary mt-4 w-full"
        disabled={selected.size < 2}
        onClick={() => {
          const { a, b } = balanceTeams(data, [...selected], match.playersPerSide)
          store.setLineups(match.id, a, b)
          onClose()
        }}
      >
        Takımları dağıt
      </button>
    </Sheet>
  )
}

function RatingsTab({ match }: { match: Match }) {
  const store = useStore()
  const { data } = store
  const players = usePlayerMap()
  const revealed = isRevealed(match, data.votes)
  const prog = votingProgress(match, data.votes, data.currentUserId)
  const ratings = matchRatings(match, data.votes)
  const mvp = matchMvp(match, data.votes)
  const me = data.currentUserId
  const { canEdit } = useGroupAccess(match.groupId)
  const iPlayed = !!me && participants(match).includes(me)
  const iVoted = !!me && prog.iVoted

  if (!revealed) {
    return (
      <div className="space-y-4">
        <BigTitle
          title={<span className="flex items-center gap-2.5"><Icon name="lock" size={20} /> OYLAMA SÜRÜYOR</span>}
          right={<span className="font-display text-2xl text-brand">{prog.done}/{prog.total}</span>}
        />
        <div className="max-w-xl space-y-3">
          {match.votingDeadline && timeLeft(match.votingDeadline) && (
            <div className="inline-block bg-amber-500/15 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-amber-500">
              {timeLeft(match.votingDeadline)} kaldı · {formatDeadline(match.votingDeadline)}
            </div>
          )}
          <div className="h-1.5 bg-surface-2">
            <div className="h-full bg-brand" style={{ width: `${(prog.done / Math.max(1, prog.total)) * 100}%` }} />
          </div>
          <p className="text-sm text-muted">
            Kime ne verildiği hiçbir zaman gösterilmez. Herkes oy verince{match.votingDeadline ? ', süre dolunca' : ''} ya da yönetici kapatınca ratingler açılır.
          </p>
          {iPlayed ? (
            <Link to={`/mac/${match.id}/oy`} className={`${btnGreen} w-full`}>
              {iVoted ? 'Oylarımı düzenle' : 'Oy ver'}
            </Link>
          ) : (
            <p className="text-xs text-muted">{me ? 'Bu maçta oynamadığın için oy veremezsin.' : 'Oy vermek için giriş yap.'}</p>
          )}
        </div>
        {canEdit && (
          <div className="max-w-xl space-y-3 pt-2">
            <BigTitle title="Yönetici" />
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs text-muted">Süreyi uzat:</span>
              {[6, 24].map((h) => (
                <button key={h} className={btnGhost} onClick={() => store.extendVoting(match.id, h)}>
                  +{h === 24 ? '1 gün' : `${h} saat`}
                </button>
              ))}
            </div>
            <button className={`${btnGhost} w-full`} onClick={() => store.setVotingClosed(match.id, true)}>
              Oylamayı şimdi kapat ve ratingleri aç
            </button>
          </div>
        )}
      </div>
    )
  }

  const teamList = (side: TeamSide) => {
    const team = side === 'A' ? match.teamA : match.teamB
    const ids = team.slots.filter((x): x is string => !!x)
    return ids
      .map((id) => ({ id, r: ratings.get(id) }))
      .sort((a, b) => (b.r?.rating ?? 0) - (a.r?.rating ?? 0))
      .map(({ id, r }) => {
        const p = players.get(id)
        const shown = match.goalsPending ? [] : match.goals
        const goals = shown.filter((g) => g.scorerId === id).length
        const assists = shown.filter((g) => g.assistId === id).length
        const isMvp = mvp?.playerId === id
        const meta = [
          p && positionText(p),
          goals > 0 && `${goals} gol`,
          assists > 0 && `${assists} asist`,
          isMvp && mvp.mvpVotes > 0 ? `${mvp.mvpVotes} MVP oyu (+${BONUS.mvp.toFixed(1).replace('.', ',')})` : r ? `${r.votes} oy` : null,
        ]
          .filter(Boolean)
          .join(' · ')
        return (
          <Link
            key={id}
            to={`/oyuncu/${id}`}
            className="flex items-center gap-3 border-b border-white/6 py-2.5 hover:bg-white/3"
            style={isMvp ? { background: 'linear-gradient(90deg, rgba(55,77,245,.25), transparent 75%)' } : undefined}
          >
            <Avatar player={p} size={34} color={isMvp ? '#374df5' : team.color} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 truncate text-[13px] font-bold">
                {p?.name ?? 'Silinmiş oyuncu'}
                {isMvp && <span className="on-media shrink-0 bg-[#374df5] px-1.5 text-[9px] font-extrabold tracking-[0.12em] text-white">MAÇIN OYUNCUSU</span>}
              </div>
              <div className="text-[11px] text-muted">{meta}</div>
            </div>
            <span className="font-display text-[22px] tabular-nums" style={{ color: r ? ratingColor(r.rating) : undefined }}>
              {r ? fmtMatch(r.rating) : '–'}
            </span>
          </Link>
        )
      })
  }

  const avg = (side: TeamSide) => {
    const vals = (side === 'A' ? match.teamA : match.teamB).slots.map((id) => (id ? ratings.get(id)?.rating : undefined)).filter((v): v is number => v != null)
    return vals.length ? fmtMatch(vals.reduce((x, y) => x + y, 0) / vals.length) : null
  }

  return (
    <div id="ratingler" className="scroll-mt-20 space-y-5">
      <div className="grid gap-8 md:grid-cols-2">
        {(['A', 'B'] as const).map((side) => {
          const team = side === 'A' ? match.teamA : match.teamB
          return (
            <div key={side} className="min-w-0">
              <BigTitle
                title={
                  <span className="flex items-center gap-2.5">
                    <span className="h-3.5 w-3.5 border border-white/20" style={{ background: team.color }} />
                    {team.name.toLocaleUpperCase('tr')}
                  </span>
                }
                right={avg(side) && <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">Ort. {avg(side)}</span>}
              />
              <div>{teamList(side)}</div>
            </div>
          )
        })}
      </div>
      <p className="text-center text-xs text-muted">
        Rating = maçta oynayan diğer oyuncuların kapalı oyları (her oy verenin en düşük ve en yüksek puanına göre düzeltilmiş) + gol, asist ve gol yememe bonusu. {prog.done}/{prog.total} kişi oy verdi.{' '}
        <Link to="/rating-nasil" className="font-semibold text-brand hover:underline">Rating nasıl belirleniyor?</Link>
      </p>
      {canEdit && (match.votingClosed || votingExpired(match)) && !prog.complete && (
        <div className="max-w-xl space-y-3">
          <BigTitle title={match.votingClosed ? 'Oylama kapatıldı' : 'Oylama süresi doldu'} />
          <p className="text-xs text-muted">Oy vermeyenler için ek süre verip oylamayı yeniden açabilirsin. Açıkken ratingler tekrar gizlenir.</p>
          <div className="flex flex-wrap gap-1.5">
            {[6, 24, 48].map((h) => (
              <button key={h} className={btnGhost} onClick={() => store.extendVoting(match.id, h)}>
                +{h >= 24 ? `${h / 24} gün` : `${h} saat`} ek süre ver
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

/** Maçta oy verenler ve vermeyenler (sadece kim; kime ne verdiği görünmez) */
function VotersList({ match, voterIds, closed = false }: { match: Match; voterIds: string[]; closed?: boolean }) {
  const players = usePlayerMap()
  const ids = participants(match)
  const done = ids.filter((id) => voterIds.includes(id))
  const waiting = ids.filter((id) => !voterIds.includes(id))
  const row = (id: string, ok: boolean) => (
    <div key={id} className="flex items-center gap-3 px-4 py-2 text-sm">
      <Avatar player={players.get(id)} size={28} />
      <span className="min-w-0 flex-1 truncate">{players.get(id)?.name ?? 'Silinmiş oyuncu'}</span>
      {ok ? (
        <span className="flex items-center gap-1 text-xs font-semibold text-brand"><Icon name="check" size={14} /> Oy verdi</span>
      ) : (
        <span className="text-xs text-muted">{closed ? 'Oy vermedi' : 'Bekleniyor'}</span>
      )}
    </div>
  )
  return (
    <div>
      <div className="section-title">
        Oylamaya katılım · {done.length}/{ids.length}
      </div>
      <div className="card divide-y divide-line">
        {waiting.map((id) => row(id, false))}
        {done.map((id) => row(id, true))}
      </div>
    </div>
  )
}

function InfoEdit({ match }: { match: Match }) {
  const store = useStore()
  const nav = useNavigate()
  const [f, setF] = useState({ date: match.date, time: match.time, venue: match.venue, a: match.teamA.name, b: match.teamB.name })
  const dirty = f.date !== match.date || f.time !== match.time || f.venue !== match.venue || f.a !== match.teamA.name || f.b !== match.teamB.name
  return (
    <div className="space-y-4">
      <div className="card space-y-3 p-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Gün</label>
            <input type="date" className="input" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
          </div>
          <div>
            <label className="label">Saat</label>
            <input type="time" className="input" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} />
          </div>
        </div>
        <div>
          <label className="label">Saha</label>
          <input className="input" value={f.venue} onChange={(e) => setF({ ...f, venue: e.target.value })} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">1. Takım adı</label>
            <input className="input" value={f.a} onChange={(e) => setF({ ...f, a: e.target.value })} />
          </div>
          <div>
            <label className="label">2. Takım adı</label>
            <input className="input" value={f.b} onChange={(e) => setF({ ...f, b: e.target.value })} />
          </div>
        </div>
        <button
          className="btn-primary w-full"
          disabled={!dirty}
          onClick={() =>
            store.updateMatch(match.id, {
              date: f.date,
              time: f.time,
              venue: f.venue,
              teamA: { ...match.teamA, name: f.a || match.teamA.name },
              teamB: { ...match.teamB, name: f.b || match.teamB.name },
            })
          }
        >
          Kaydet
        </button>
      </div>
      {match.status === 'finished' && (
        <ConfirmButton question='Maç tekrar "planlandı" durumuna alınacak ve bu maçın tüm oyları silinecek. Emin misin?' onConfirm={() => store.reopenMatch(match.id)}>
          Maçı planlandı durumuna geri al
        </ConfirmButton>
      )}
      <ConfirmButton
        danger
        className="btn-danger w-full"
        question="Bu maç ve tüm oyları silinecek. Emin misin?"
        onConfirm={() => {
          store.deleteMatch(match.id)
          nav(`/grup/${match.groupId}`, { replace: true })
        }}
      >
        <Icon name="trash" size={16} /> Maçı sil
      </ConfirmButton>
    </div>
  )
}

/**
 * Telefon, maç önü (tasarım MO-B): ekranın altına yapışık katılım çubuğu. Kaydırırken hep görünür;
 * katılımını bildirince tek satıra iner.
 */
function AttendanceBar({ match }: { match: Match }) {
  const store = useStore()
  const me = store.data.currentUserId
  const { yes, need, missing } = attendanceInfo(match)
  const mine = me ? match.attendance?.[me] : undefined
  if (!me) return null
  const set = (v: 'yes' | 'no') => store.setAttendance(match.id, me, mine === v ? null : v)
  return (
    <div className="fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-30 border-t-2 border-brand bg-surface px-4 py-2.5 lg:hidden">
      <div className="mb-2 flex items-center justify-between text-xs">
        <b>
          {yes}/{need} geliyor
        </b>
        {missing > 0 ? (
          <button onClick={() => shareMissing(match, missing)} className="min-h-8 font-extrabold uppercase tracking-[0.08em] text-amber-500">
            {missing} eksik · paylaş
          </button>
        ) : (
          <span className="font-extrabold uppercase tracking-[0.08em] text-brand">Kadro tamam</span>
        )}
      </div>
      {mine ? (
        <div className="flex items-center justify-between gap-3">
          <span className={`text-sm font-bold ${mine === 'yes' ? 'text-brand' : 'text-red-500'}`}>{mine === 'yes' ? '✓ Geliyorsun' : '✕ Gelmiyorsun'}</span>
          <button onClick={() => set(mine === 'yes' ? 'no' : 'yes')} className="btn-hero h-11 border border-white/20">
            {mine === 'yes' ? 'Gelemiyorum' : 'Geliyorum'}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-1.5">
          <button onClick={() => set('yes')} className="btn-hero h-12 bg-brand text-black">
            Geliyorum
          </button>
          <button onClick={() => set('no')} className="btn-hero h-12 border border-white/20">
            Gelmiyorum
          </button>
        </div>
      )}
    </div>
  )
}

/**
 * Telefon, maç sonu (tasarım MS-B): sahadan önce maçın oyuncusu ve senin ratingin (gücüne etkisiyle).
 * Oylama sürüyorsa yerine büyük "Oy ver" çağrısı.
 */
function PostHighlights({ match }: { match: Match }) {
  const { data } = useStore()
  const players = usePlayerMap()
  const me = data.currentUserId
  const revealed = isRevealed(match, data.votes)
  const prog = votingProgress(match, data.votes, me)
  const iPlayed = !!me && participants(match).includes(me)

  if (!revealed) {
    if (!iPlayed) return null
    return (
      <div className="px-4 pt-4 lg:hidden">
        {prog.iVoted ? (
          <div className="flex items-center justify-between border border-line p-4 text-sm">
            <span>
              <b>Oyun alındı</b>
              <span className="block text-xs text-muted">Ratingler herkes oy verince açılır · {prog.done}/{prog.total}</span>
            </span>
            <Link to={`/mac/${match.id}/oy`} className="btn-hero h-11 border border-white/20">
              Düzenle
            </Link>
          </div>
        ) : (
          <Link to={`/mac/${match.id}/oy`} className="flex items-center justify-between bg-brand p-5 text-black">
            <span>
              <span className="block font-display text-4xl">OY VER</span>
              <span className="mt-2 block text-[11px] font-extrabold uppercase tracking-[0.12em]">
                {participants(match).length - 1} oyuncu · {prog.done}/{prog.total} oy verdi
              </span>
            </span>
            <Icon name="arrow" size={30} />
          </Link>
        )}
      </div>
    )
  }

  const mvp = matchMvp(match, data.votes)
  const mvpPlayer = mvp ? players.get(mvp.playerId) : undefined
  const mine = me ? matchRatings(match, data.votes).get(me)?.rating : undefined
  const step = me ? generalRating(data, me).steps.find((st) => st.match.id === match.id) : undefined
  const shown = match.goalsPending ? [] : match.goals
  const mvpGoals = mvp ? shown.filter((g) => g.scorerId === mvp.playerId).length : 0
  const mvpAssists = mvp ? shown.filter((g) => g.assistId === mvp.playerId).length : 0
  if (!mvp && mine == null) return null

  return (
    <div className="space-y-2 px-4 pt-4 lg:hidden">
      {mvp && mvpPlayer && (
        <Link to={`/oyuncu/${mvp.playerId}`} className="on-media flex items-center gap-3 p-4" style={{ background: 'linear-gradient(135deg, #374df5, #1e2a8a)' }}>
          <Avatar player={mvpPlayer} size={56} color="#374df5" />
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] font-extrabold uppercase tracking-[0.16em] text-white/75">Maçın oyuncusu</span>
            <span className="mt-1.5 block truncate font-display text-[22px] text-white">{mvpPlayer.name.toLocaleUpperCase('tr')}</span>
            <span className="text-[11px] text-white/80">
              {[mvpGoals > 0 && `${mvpGoals} gol`, mvpAssists > 0 && `${mvpAssists} asist`, mvp.mvpVotes > 0 && `${mvp.mvpVotes} MVP oyu`].filter(Boolean).join(' · ')}
            </span>
          </span>
          <span className="font-display text-4xl text-white">{fmtMatch(mvp.rating)}</span>
        </Link>
      )}
      <div className="grid grid-cols-2 gap-2">
        {mine != null && (
          <div className="border border-line p-3">
            <span className="block text-[9px] font-extrabold uppercase tracking-[0.14em] text-muted">Senin ratingin</span>
            <span className="mt-1.5 block font-display text-[28px]" style={{ color: ratingColor(mine) }}>
              {fmtMatch(mine)}
            </span>
            {step && (
              <span className={`text-[11px] font-bold ${step.after >= step.before ? 'text-brand' : 'text-red-500'}`}>
                {step.after >= step.before ? '▲' : '▼'} güç {fmtGeneral(step.before)} → {fmtGeneral(step.after)}
              </span>
            )}
          </div>
        )}
        <button
          onClick={() => document.getElementById('ratingler')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          className={`border border-line p-3 text-left ${mine == null ? 'col-span-2' : ''}`}
        >
          <span className="block text-[9px] font-extrabold uppercase tracking-[0.14em] text-muted">Tüm ratingler</span>
          <span className="mt-1.5 block font-display text-[28px]">{participants(match).length}</span>
          <span className="text-[11px] text-muted">oyuncu · listeye git ↓</span>
        </button>
      </div>
    </div>
  )
}
