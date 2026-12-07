import { useMemo, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { canEditPlayer, isDemoPlayer, isMember } from '../lib/groups'
import type { AppData, Attributes, AttrKey, Group, Match, Player } from '../types'
import { useStore } from '../store/StoreContext'
import { Avatar, Icon } from '../components/ui'
import PhotoPicker from '../components/PhotoPicker'
import { attrKeysFor, attrLabels, positionText } from '../lib/constants'
import { GENERAL_START } from '../lib/rating'
import { generalRating, matchMvp, matchRatings, participants, playerAttributes, playerSummary, score, sideOf, type GeneralStep, type PlayerSummary } from '../lib/stats'
import { avg, fmtGeneral, fmtGeneralDelta, fmtMatch, ratingColor } from '../lib/utils'

/**
 * Oyuncu kartı ekranı (tasarım K1 · Ö1 · G1 · S1).
 * Üstte kimlik (fotoğraf, bilgi ızgarası, rakam şeridi) ve özellik radarı;
 * altta genel rating gelişimi ve maç maç gezilen sonuçlar.
 */
export default function PlayerPage() {
  const { id } = useParams()
  const { data } = useStore()
  const player = data.players.find((p) => p.id === id)
  if (!player)
    return (
      <div className="px-4 py-16 lg:px-0">
        <h1 className="font-display text-4xl">OYUNCU BULUNAMADI</h1>
        <Link to="/" className="btn-hero mt-6 bg-brand text-black">Ana sayfa</Link>
      </div>
    )
  return <PlayerScreen key={player.id} player={player} />
}

const MONTHS = ['OCA', 'ŞUB', 'MAR', 'NİS', 'MAY', 'HAZ', 'TEM', 'AĞU', 'EYL', 'EKİ', 'KAS', 'ARA']
const DAYS = ['PAZ', 'PZT', 'SAL', 'ÇAR', 'PER', 'CUM', 'CMT']
const dayMonth = (iso: string) => {
  const [, m, d] = iso.split('-').map(Number)
  return `${d} ${MONTHS[m! - 1]}`
}
const weekdayDayMonth = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return `${DAYS[new Date(y!, m! - 1, d!).getDay()]} ${d} ${MONTHS[m! - 1]}`
}
const box = 'border border-line bg-surface'

function PlayerScreen({ player }: { player: Player }) {
  const { data } = useStore()
  const s = useMemo(() => playerSummary(data, player), [data, player])
  const gh = useMemo(() => generalRating(data, player.id), [data, player.id])
  const isSelf = data.currentUserId === player.id

  // Kart kimliktir: tüm gruplardaki oylardan oluşur. Gruplar ayrıca kendi istatistikleriyle listelenir.
  const groupsOf = data.groups.filter((g) => g.memberIds.includes(player.id))
  const visibleGroups = groupsOf.filter((g) => g.isPublic || isMember(g, data.currentUserId))
  const groupStats = useMemo(
    () =>
      visibleGroups
        .map((g) => {
          const ids = new Set(data.matches.filter((m) => m.groupId === g.id).map((m) => m.id))
          const scoped: AppData = { ...data, matches: data.matches.filter((m) => ids.has(m.id)), votes: data.votes.filter((v) => ids.has(v.matchId)) }
          return { group: g, s: playerSummary(scoped, player), admin: g.adminIds.includes(player.id) }
        })
        .sort((a, b) => b.s.matches - a.s.matches || a.group.name.localeCompare(b.group.name, 'tr')),
    [data, player],
  )
  const primary = groupStats[0]?.group ?? groupsOf[0]
  const upcoming = data.matches
    .filter((m) => m.status === 'planned' && (participants(m).includes(player.id) || m.attendance?.[player.id] === 'yes'))
    .filter((m) => visibleGroups.some((g) => g.id === m.groupId))
    .sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1))

  // Özellik karşılaştırması: oyuncunun gruplarındaki diğer üyelerin ortalaması
  const groupAvg = useMemo(() => {
    const ids = new Set(visibleGroups.flatMap((g) => g.memberIds))
    ids.delete(player.id)
    const list = [...ids].filter((pid) => !isDemoPlayer(pid) || player.id.startsWith('demo-')).map((pid) => playerAttributes(data, pid)?.attrs).filter((a): a is Attributes => !!a)
    if (!list.length) return null
    return Object.fromEntries(attrKeysFor(player.position).map((k) => [k, Math.round(avg(list.map((a) => a[k])))])) as Partial<Record<AttrKey, number>>
  }, [data, player])

  const form = s.form.filter((f) => visibleGroups.some((g) => g.id === f.match.groupId))

  return (
    <div className="px-4 pb-12 pt-5 lg:px-0">
      <div className="mb-4 flex items-center gap-2.5 text-[13px] text-muted">
        <Link to="/" className="hover:text-ink">Ana sayfa</Link>
        <span aria-hidden>›</span>
        <span className="truncate font-semibold text-ink">{isSelf ? 'Oyuncu kartım' : player.name}</span>
        {canEditPlayer(data, player.id) && (
          <Link to={`/oyuncu/${player.id}/duzenle`} className="ml-auto flex shrink-0 items-center gap-1.5 border border-white/20 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-ink hover:border-brand hover:text-brand">
            <Icon name="edit" size={14} /> Bilgileri düzenle
          </Link>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Hero player={player} s={s} gh={gh} group={primary} groupCount={groupsOf.length} next={upcoming[0]} canEdit={canEditPlayer(data, player.id)} isSelf={isSelf} />
        <Traits player={player} s={s} groupAvg={groupAvg} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Growth player={player} steps={gh.steps} current={gh.current} />
        <MatchesPanel player={player} form={form} groups={visibleGroups.filter((g) => form.some((f) => f.match.groupId === g.id))} />
      </div>

    </div>
  )
}

/* ---------------- Kimlik (K1) ---------------- */

function Hero({
  player, s, gh, group, groupCount, next, canEdit, isSelf,
}: { player: Player; s: PlayerSummary; gh: { current: number; steps: GeneralStep[] }; group?: Group; groupCount: number; next?: Match; canEdit: boolean; isSelf: boolean }) {
  const [photoOpen, setPhotoOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const last = gh.steps.at(-1)
  const delta = last ? last.after - last.before : null
  const last5 = s.form.slice(-5)
  const wins5 = last5.filter((f) => f.result === 'G').length
  const winPct = s.matches ? Math.round((s.wins / s.matches) * 100) : null
  const hasGeneral = s.generalMatches > 0

  const share = async () => {
    const url = window.location.href
    const title = `${player.name} · Halısaha oyuncu kartı`
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title, url })
      } catch {
        /* vazgeçildi */
      }
      return
    }
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      /* pano kapalı */
    }
  }

  const info: [string, ReactNode][] = [
    ['Mevki', positionText(player)],
    ['Forma', [player.number ? `#${player.number}` : null, player.size && `${player.size} beden`].filter(Boolean).join(' · ') || '–'],
    ['Ayak', player.foot],
    ['Maçın oyuncusu', s.mvps ? `${s.mvps} kez` : '–'],
    ['Seri', last5.length ? `Son ${last5.length} maçta ${wins5} galibiyet` : '–'],
    ['Sıradaki maç', next ? <Link to={`/mac/${next.id}`} className="hover:text-brand">{weekdayDayMonth(next.date)} · {next.time}</Link> : '–'],
  ]
  const strip: { k: string; v: string; d?: string; color?: string; dColor?: string }[] = [
    { k: 'Maç', v: String(s.matches) },
    { k: 'Galibiyet', v: String(s.wins), d: winPct != null ? `%${winPct}` : undefined },
    { k: 'Gol', v: String(s.goals) },
    { k: 'Asist', v: String(s.assists) },
    {
      k: 'Genel rating',
      v: hasGeneral ? fmtGeneral(s.general) : '–',
      color: hasGeneral ? ratingColor(s.general) : undefined,
      d: delta != null && Math.abs(delta) >= 0.005 ? `${delta > 0 ? '▲' : '▼'} ${Math.abs(delta * 10).toFixed(1)}` : undefined,
      dColor: delta != null && delta < 0 ? '#f87171' : '#22c55e',
    },
  ]

  return (
    <section
      className="relative overflow-hidden border p-5 sm:p-6"
      style={{
        borderColor: 'color-mix(in srgb, var(--color-brand) 25%, var(--color-line))',
        background: 'radial-gradient(90% 120% at 15% 0%, color-mix(in srgb, var(--color-brand) 22%, var(--color-bg)) 0%, color-mix(in srgb, var(--color-brand) 7%, var(--color-bg)) 50%, var(--color-bg) 100%)',
      }}
    >
      {player.number > 0 && (
        <div aria-hidden className="pointer-events-none absolute left-4 top-2 select-none font-display text-[200px] text-brand/10 sm:text-[260px]">{player.number}</div>
      )}
      <div className="relative flex flex-col gap-5 sm:flex-row sm:gap-7">
        {/* Fotoğraf */}
        <div className="relative mx-auto flex h-[220px] w-[190px] shrink-0 items-end justify-center sm:mx-0 sm:h-[270px] sm:w-[230px]">
          {player.photoUrl ? (
            <img src={player.photoUrl} alt="" className="h-full w-full object-contain object-bottom drop-shadow-[0_10px_20px_rgba(0,0,0,.45)]" />
          ) : (
            <div className="mb-6">
              <Avatar player={player} size={150} color="#16a34a" />
            </div>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={() => setPhotoOpen((o) => !o)}
              className="on-media absolute bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap bg-black/70 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-white hover:bg-black/85"
            >
              {player.photoUrl ? 'Fotoğrafı değiştir' : '+ Fotoğraf ekle'}
            </button>
          )}
        </div>

        {/* Ad ve bilgiler */}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="font-display text-[clamp(32px,7vw,46px)]">{player.name.toLocaleUpperCase('tr')}</h1>
              {group && (
                <div className="mt-2.5 text-sm font-semibold">
                  <Link to={`/grup/${group.id}`} className="hover:text-brand">{group.name}</Link>
                  {groupCount > 1 && <span className="font-medium text-muted"> · +{groupCount - 1} grup</span>}
                </div>
              )}
              <div className="mt-1.5 text-xs text-muted">
                {[positionText(player), `${player.foot} ayak`, player.number ? `#${player.number}` : null].filter(Boolean).join(' · ')}
              </div>
            </div>
            <button type="button" onClick={share} className="shrink-0 bg-brand px-3.5 py-2.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-black hover:brightness-110">
              {copied ? 'Kopyalandı' : isSelf ? 'Kartı paylaş' : 'Paylaş'}
            </button>
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
            {info.map(([k, v]) => (
              <div key={k} className="min-w-0">
                <dt className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-muted">{k}</dt>
                <dd className="mt-1 truncate font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {photoOpen && canEdit && (
        <div className={`relative mt-5 ${box} p-4`}>
          <PhotoPicker player={player} />
        </div>
      )}

      {/* Rakam şeridi */}
      <div className="relative mt-5 grid grid-cols-2 border border-white/12 bg-black/30 sm:grid-cols-5">
        {strip.map((x, i) => (
          <div key={x.k} className={`px-4 py-3 ${i ? 'sm:border-l sm:border-white/10' : ''} ${i === 4 ? 'col-span-2 border-t border-white/10 sm:col-span-1 sm:border-t-0' : i >= 2 ? 'border-t border-white/10 sm:border-t-0' : ''} ${i % 2 === 1 && i < 4 ? 'border-l border-white/10' : ''}`}>
            <div className="text-[11px] text-muted">{x.k}</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-display text-[26px]" style={{ color: x.color }}>{x.v}</span>
              {x.d && <span className="text-[11px] font-bold" style={{ color: x.dColor ?? '#22c55e' }}>{x.d}</span>}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

/* ---------------- Özellikler (Ö1): radar, grup ortalamasıyla ---------------- */

function Traits({ player, s, groupAvg }: { player: Player; s: PlayerSummary; groupAvg: Partial<Record<AttrKey, number>> | null }) {
  const keys = attrKeysFor(player.position)
  const labels = attrLabels(player.position)
  const W = 340, H = 320, CX = 170, CY = 160, R = 100
  const pt = (i: number, r: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / keys.length
    return [CX + r * Math.cos(a), CY + r * Math.sin(a)] as const
  }
  const poly = (fn: (i: number) => number) => keys.map((_, i) => pt(i, fn(i)).map((n) => n.toFixed(1)).join(',')).join(' ')
  const attrs = s.attrs

  return (
    <section className={`${box} px-5 py-4`}>
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-bold">Özellikler</h2>
          <p className="mt-0.5 text-xs text-muted">{attrs ? `${s.attrVotes} oydan${groupAvg ? ' · grup ortalamasıyla' : ''}` : 'İlk maçın oyları açılınca görünür'}</p>
        </div>
        {attrs && groupAvg && (
          <span className="flex items-center gap-1.5 text-[11px] text-muted">
            <span className="w-3.5 border-t-2 border-dashed border-muted" />Grup
          </span>
        )}
      </div>
      <div className="relative mx-auto mt-2 aspect-[340/320] w-full max-w-[340px]">
        <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full" aria-hidden>
          {[1 / 3, 2 / 3, 1].map((f) => (
            <polygon key={f} points={poly(() => R * f)} fill="none" stroke="var(--color-line)" />
          ))}
          {keys.map((_, i) => {
            const [x, y] = pt(i, R)
            return <line key={i} x1={CX} y1={CY} x2={x} y2={y} stroke="var(--color-line)" />
          })}
          {attrs && groupAvg && <polygon points={poly((i) => (R * (groupAvg[keys[i]!] ?? 0)) / 99)} fill="none" stroke="var(--color-muted)" strokeWidth="1.5" strokeDasharray="4 4" />}
          {attrs && (
            <>
              <polygon points={poly((i) => (R * attrs[keys[i]!]) / 99)} fill="color-mix(in srgb, var(--color-brand) 28%, transparent)" stroke="var(--color-brand)" strokeWidth="2" />
              {keys.map((k, i) => {
                const [x, y] = pt(i, (R * attrs[k]) / 99)
                return <circle key={k} cx={x} cy={y} r="4" fill="var(--color-brand)" />
              })}
            </>
          )}
        </svg>
        {keys.map((k, i) => {
          const [x, y] = pt(i, R + 36)
          const v = attrs?.[k]
          const a = groupAvg?.[k]
          const d = v != null && a != null ? v - a : null
          return (
            <div key={k} className="absolute w-24 -translate-x-1/2 -translate-y-1/2 text-center" style={{ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` }}>
              <div className="text-lg font-extrabold leading-tight">{v ?? '–'}</div>
              <div className="text-[11px] text-muted">
                {labels[k].long}
                {d != null && d !== 0 && <span className={`ml-1 font-bold ${d > 0 ? 'text-brand' : 'text-red-400'}`}>{d > 0 ? `+${d}` : d}</span>}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

/* ---------------- Rating gelişimi (G1): kutular + çizgi grafik ---------------- */

function Growth({ player, steps, current }: { player: Player; steps: GeneralStep[]; current: number }) {
  const { data } = useStore()
  const mvpIds = useMemo(() => new Set(steps.filter((st) => matchMvp(st.match, data.votes)?.playerId === player.id).map((st) => st.match.id)), [steps, data.votes, player.id])

  if (!steps.length)
    return (
      <section className={`${box} px-5 py-4`}>
        <h2 className="text-[15px] font-bold">Genel rating</h2>
        <p className="mt-6 text-sm text-muted">Herkes {fmtGeneral(GENERAL_START)} ile başlar. İlk maçın oyları açılınca gelişim grafiği burada çıkar.</p>
        <Link to="/rating-nasil" className="mt-4 inline-block text-xs font-bold text-brand">Rating nasıl belirleniyor? →</Link>
      </section>
    )

  const vals = steps.map((st) => st.after)
  const maxV = Math.max(...vals)
  const minV = Math.min(...vals)
  const maxStep = steps[vals.indexOf(maxV)]!
  const pad = Math.max(0.1, (maxV - minV) * 0.18)
  const lo = minV - pad
  const hi = maxV + pad
  const n = steps.length
  const X = (i: number) => (n === 1 ? 50 : 3 + (i * 94) / (n - 1))
  const Y = (v: number) => ((hi - v) / (hi - lo)) * 100
  const line = vals.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(2)} ${Y(v).toFixed(2)}`).join('')
  const area = `${line}L${X(n - 1).toFixed(2)} 100L${X(0).toFixed(2)} 100Z`
  const ticks = [0, 1, 2, 3].map((i) => lo + ((hi - lo) * (i + 0.5)) / 4)
  // Ay etiketleri: ayın ilk maçı; çok sıkışırsa seyrelt
  let months = steps.map((st, i) => ({ i, m: st.match.date.slice(0, 7) })).filter((x, j, arr) => j === 0 || x.m !== arr[j - 1]!.m)
  if (months.length > 6) months = months.filter((_, j) => j % Math.ceil(months.length / 6) === 0)
  const total = current - GENERAL_START

  const tiles = [
    { k: 'Güncel', v: fmtGeneral(current) },
    { k: 'En yüksek', v: fmtGeneral(maxV) },
    { k: 'En düşük', v: fmtGeneral(minV) },
    { k: 'Başlangıçtan', v: fmtGeneralDelta(total), color: total >= 0 ? '#22c55e' : '#f87171' },
  ]

  return (
    <section className={`${box} px-5 py-4`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-bold">Genel rating: {fmtGeneral(current)}</h2>
        <span className="text-xs text-muted">En yüksek: {fmtGeneral(maxV)} ({dayMonth(maxStep.match.date).toLocaleLowerCase('tr')})</span>
      </div>
      <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.k} className="bg-surface-2 px-3 py-2.5">
            <div className="text-[11px] text-muted">{t.k}</div>
            <div className="mt-1.5 font-display text-2xl" style={{ color: t.color }}>{t.v}</div>
          </div>
        ))}
      </div>

      <div className="relative mt-4 pb-6 pl-8">
        <div className="relative h-[220px]">
          {ticks.map((v) => (
            <span key={v} className="absolute -left-8 -translate-y-1/2 text-[10px] text-muted" style={{ top: `${Y(v)}%` }}>{fmtGeneral(v)}</span>
          ))}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            {ticks.map((v) => (
              <line key={v} x1="0" x2="100" y1={Y(v)} y2={Y(v)} stroke="var(--color-line)" vectorEffect="non-scaling-stroke" />
            ))}
            <path d={area} fill="color-mix(in srgb, var(--color-brand) 12%, transparent)" />
            <path d={line} fill="none" stroke="var(--color-brand)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          </svg>
          {steps.map((st, i) => {
            const mvp = mvpIds.has(st.match.id)
            return (
              <Link
                key={st.match.id}
                to={`/mac/${st.match.id}`}
                title={`${dayMonth(st.match.date)} · maç puanı ${fmtMatch(st.matchRating)} · genel ${fmtGeneral(st.after)}${mvp ? ' · maçın oyuncusu' : ''}`}
                className={`absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full transition hover:scale-125 ${mvp ? 'h-5 w-5 bg-[#f5c518] text-black' : 'h-2.5 w-2.5 border-2 border-brand bg-bg'}`}
                style={{ left: `${X(i)}%`, top: `${Y(st.after)}%` }}
              >
                {mvp && <Icon name="star" size={11} filled />}
              </Link>
            )
          })}
        </div>
        {months.map(({ i, m }) => (
          <span key={m} className="absolute bottom-0 -translate-x-1/2 text-[10px] text-muted" style={{ left: `calc(2rem + (100% - 2rem) * ${X(i) / 100})` }}>
            {MONTHS[Number(m.slice(5)) - 1]}
          </span>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
        {mvpIds.size > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-[#f5c518]" />Maçın oyuncusu olduğu maç
          </span>
        )}
        <span>Her nokta bir maç sonrası genel rating</span>
        <Link to="/rating-nasil" className="ml-auto font-bold text-brand">Rating nasıl? →</Link>
      </div>
    </section>
  )
}

/* ---------------- Maçları (S1): maç maç gezin + filtre ---------------- */

type Filter = 'G' | 'B' | 'M' | 'mvp' | 'gol' | 'asist'
const RESULT_TEXT = { G: 'GALİBİYET', B: 'BERABERLİK', M: 'MAĞLUBİYET' } as const
const RESULT_COLOR = { G: '#22c55e', B: 'var(--color-muted)', M: '#f87171' } as const

function MatchesPanel({ player, form, groups }: { player: Player; form: PlayerSummary['form']; groups: Group[] }) {
  const { data } = useStore()
  const [gid, setGid] = useState('all')
  const [filter, setFilter] = useState<Filter | null>(null)
  const [idx, setIdx] = useState(0)

  const rows = useMemo(
    () =>
      form.map((f) => {
        const m = f.match
        const pending = !!m.goalsPending
        const ratings = [...matchRatings(m, data.votes).values()].sort((a, b) => b.rating - a.rating)
        const rank = ratings.findIndex((r) => r.playerId === player.id)
        const mvp = matchMvp(m, data.votes)
        return {
          ...f,
          pending,
          goals: pending ? null : m.goals.filter((g) => g.scorerId === player.id).length,
          assists: pending ? null : m.goals.filter((g) => g.assistId === player.id).length,
          rank: rank >= 0 ? rank + 1 : null,
          rated: ratings.length,
          mvp: mvp?.playerId === player.id ? mvp : null,
        }
      }),
    [form, data.votes, player.id],
  )
  const scoped = gid === 'all' ? rows : rows.filter((r) => r.match.groupId === gid)
  const test = (r: (typeof rows)[number], f: Filter) =>
    f === 'mvp' ? !!r.mvp : f === 'gol' ? (r.goals ?? 0) > 0 : f === 'asist' ? (r.assists ?? 0) > 0 : r.result === f
  const chips: { f: Filter; label: string }[] = [
    { f: 'G', label: 'Galibiyet' },
    { f: 'B', label: 'Beraberlik' },
    { f: 'M', label: 'Mağlubiyet' },
    { f: 'mvp', label: 'Maçın oyuncusu' },
    { f: 'gol', label: 'Gol attığı' },
    { f: 'asist', label: 'Asist yaptığı' },
  ]
  const list = (filter ? scoped.filter((r) => test(r, filter)) : scoped).slice().reverse()
  const i = Math.min(idx, Math.max(0, list.length - 1))
  const cur = list[i]
  const count = (f: Filter) => scoped.filter((r) => test(r, f)).length
  const rated = scoped.filter((r) => r.rating != null)
  const approved = scoped.filter((r) => !r.pending)
  const perMatch = (k: 'goals' | 'assists') => (approved.length ? (approved.reduce((t, r) => t + (r[k] ?? 0), 0) / approved.length).toFixed(2) : '–')
  const w = scoped.filter((r) => r.result === 'G').length
  const d = scoped.filter((r) => r.result === 'B').length

  return (
    <section className={`${box} px-5 py-4`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="text-[15px] font-bold">Maçları</h2>
        {groups.length > 1 ? (
          <>
            <span className="h-4 w-px bg-line" />
            <select
              aria-label="Grup"
              value={gid}
              onChange={(e) => {
                setGid(e.target.value)
                setIdx(0)
              }}
              className="bg-transparent text-sm font-semibold text-ink outline-none"
            >
              <option value="all">Tüm gruplar</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
            </select>
          </>
        ) : (
          groups[0] && (
            <>
              <span className="h-4 w-px bg-line" />
              <span className="text-sm font-semibold">{groups[0].name}</span>
            </>
          )
        )}
        {scoped.length > 0 && (
          <span className="ml-auto text-xs text-muted">
            {scoped.length} maç · {w}G {d}B {scoped.length - w - d}M
          </span>
        )}
      </div>

      {scoped.length === 0 ? (
        <p className="mt-6 text-sm text-muted">Henüz biten maçı yok.</p>
      ) : (
        <div className="mt-4 grid gap-5 sm:grid-cols-[minmax(0,1fr)_200px]">
          {cur ? (
            <MatchCard row={cur} player={player} pos={list.length - i} total={list.length} onOlder={i < list.length - 1 ? () => setIdx(i + 1) : undefined} onNewer={i > 0 ? () => setIdx(i - 1) : undefined} />
          ) : (
            <div className="grid place-items-center border border-line bg-bg p-6 text-sm text-muted">Bu filtrede maç yok.</div>
          )}
          <div>
            <div className="text-sm font-bold">Filtre</div>
            <div className="mt-3 flex flex-wrap gap-2">
              {chips.map((c) => {
                const on = filter === c.f
                const n = count(c.f)
                return (
                  <button
                    key={c.f}
                    type="button"
                    disabled={!n && !on}
                    aria-pressed={on}
                    onClick={() => {
                      setFilter(on ? null : c.f)
                      setIdx(0)
                    }}
                    className={`inline-flex items-center gap-2 border px-2.5 py-1.5 text-xs disabled:opacity-40 ${on ? 'border-brand bg-brand font-bold text-black' : 'border-white/15 text-white/80 hover:border-white/40'}`}
                  >
                    {c.label} <b>{n}</b>
                  </button>
                )
              })}
            </div>
            <dl className="mt-4 space-y-1 text-xs text-muted">
              <div className="flex justify-between gap-2"><dt>Ortalama maç puanı</dt><dd className="font-bold text-ink">{rated.length ? avg(rated.map((r) => r.rating!)).toFixed(2) : '–'}</dd></div>
              <div className="flex justify-between gap-2"><dt>Maç başına gol</dt><dd className="font-bold text-ink">{perMatch('goals')}</dd></div>
              <div className="flex justify-between gap-2"><dt>Maç başına asist</dt><dd className="font-bold text-ink">{perMatch('assists')}</dd></div>
            </dl>
          </div>
        </div>
      )}
    </section>
  )
}

function MatchCard({
  row, player, pos, total, onOlder, onNewer,
}: {
  row: PlayerSummary['form'][number] & { pending: boolean; goals: number | null; assists: number | null; rank: number | null; rated: number; mvp: { mvpVotes: number } | null }
  player: Player
  pos: number
  total: number
  onOlder?: () => void
  onNewer?: () => void
}) {
  const m = row.match
  const sc = score(m)
  const side = sideOf(m, player.id)
  const arrow = 'grid h-8 w-8 place-items-center rounded-full border border-white/20 hover:border-brand hover:text-brand disabled:opacity-30 disabled:hover:border-white/20 disabled:hover:text-inherit'
  const team = (t: Match['teamA'], mine: boolean, right?: boolean) => (
    <span className={`flex min-w-0 items-center gap-2 text-[13px] font-bold ${right ? 'justify-end' : ''} ${mine ? 'text-brand' : ''}`}>
      {!right && <span className="h-2.5 w-2.5 shrink-0 border border-white/30" style={{ background: t.color }} />}
      <span className="truncate">{t.name}</span>
      {right && <span className="h-2.5 w-2.5 shrink-0 border border-white/30" style={{ background: t.color }} />}
    </span>
  )
  const tile = (label: string, value: ReactNode, color?: string) => (
    <div className="px-2 py-2.5 text-center">
      <div className="font-display text-2xl" style={{ color }}>{value}</div>
      <div className="mt-1 text-[10px] text-muted">{label}</div>
    </div>
  )
  return (
    <div className="border border-line bg-bg p-4">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={onOlder} disabled={!onOlder} aria-label="Önceki maç" className={arrow}>
          <Icon name="back" size={14} />
        </button>
        <span className="text-xs text-muted">{dayMonth(m.date)} · maç {pos}/{total}</span>
        <button type="button" onClick={onNewer} disabled={!onNewer} aria-label="Sonraki maç" className={arrow}>
          <Icon name="back" size={14} className="rotate-180" />
        </button>
      </div>
      <Link to={`/mac/${m.id}`} className="mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 hover:opacity-90">
        {team(m.teamA, side === 'A')}
        <span className="font-display text-4xl tabular-nums">{sc.a}–{sc.b}</span>
        {team(m.teamB, side === 'B', true)}
      </Link>
      <div className="mt-2 text-center text-[10px] font-extrabold tracking-[0.14em]" style={{ color: RESULT_COLOR[row.result] }}>{RESULT_TEXT[row.result]}</div>
      <div className="mt-4 grid grid-cols-4 border border-line bg-surface">
        {tile('Ratingin', row.rating != null ? fmtMatch(row.rating) : '–', row.rating != null ? ratingColor(row.rating) : undefined)}
        {tile('Gol', row.goals ?? '–')}
        {tile('Asist', row.assists ?? '–')}
        {tile('Maçtaki sıran', row.rank ? `${row.rank}.` : '–')}
      </div>
      {row.pending && <p className="mt-2 text-[11px] text-muted">Gol ve asistler yönetici onayı bekliyor.</p>}
      {row.mvp && (
        <div className="on-media mt-2.5 bg-[#374df5] px-3 py-1.5 text-center text-[10px] font-extrabold tracking-[0.14em] text-white">
          MAÇIN OYUNCUSU{row.mvp.mvpVotes > 0 && ` · ${row.mvp.mvpVotes} OY`}
        </div>
      )}
    </div>
  )
}
