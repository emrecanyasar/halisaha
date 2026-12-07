import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Pitch, { type PitchDisplay } from '../components/Pitch'
import { Icon, Sheet } from '../components/ui'
import { ATTR_LABELS, FORMATIONS, PLAYERS_PER_SIDE_OPTIONS, TEAM_COLORS, formationLabel } from '../lib/constants'
import { moveOnPitch } from '../lib/pitch'
import { ATTR_KEYS } from '../types'
import { ATTR_ORDER } from '../lib/constants'
import AttrSlider from '../components/AttrSlider'
import { useIsDesktop } from '../lib/hooks'
import { ratingColor } from '../lib/utils'
import {
  ATTR_PRESETS,
  normalizeLineup,
  attrsOf,
  hasRatings,
  powerOf,
  teamStrength,
  benchOf,
  decodeLineup,
  distribute,
  encodeLineup,
  makePlayer,
  newLineup,
  parseNames,
  resizeLineup,
  toMatch,
  toPlayerMap,
  type LineupPlayer,
  type LineupState,
} from '../lib/lineup'
import { renderLineupPng, shareOrDownloadPng } from '../lib/lineupImage'
import type { Group, Player, Team, TeamSide } from '../types'
import { useStore } from '../store/StoreContext'
import { realGroups } from '../lib/home'
import { membersOf } from '../lib/groups'
import { playerAttributes } from '../lib/stats'

const DRAFT_KEY = 'halisaha:kadro'

/** Paylaşım linki: #/kadro?k=<kod> (site # tabanlı yönlendirme kullanıyor) */
const lineupShareUrl =(code: string) => `${window.location.origin}${window.location.pathname}#/kadro?k=${code}`

const loadInitial = (code: string | null): { state: LineupState; fromLink: boolean } => {
  if (code) {
    const s = decodeLineup(code)
    if (s) return { state: s, fromLink: true }
  }
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    if (raw) return { state: normalizeLineup(JSON.parse(raw) as LineupState), fromLink: false }
  } catch {
    /* taslak okunamadı */
  }
  return { state: newLineup(), fromLink: false }
}

/** Giriş gerektirmeyen kadro kurma aracı. */
export default function LineupToolPage() {
  const { data } = useStore()
  const myGroups = useMemo(() => realGroups(data), [data])
  const [params, setParams] = useSearchParams()
  const [{ state: initial, fromLink }] = useState(() => loadInitial(params.get('k')))
  const [s, setS] = useState<LineupState>(initial)
  const [names, setNames] = useState('')
  const [picker, setPicker] = useState<{ side: TeamSide; index: number } | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // Taslağı sakla; linkle açıldıysa adres çubuğunu temizle (sonraki değişiklikler taslağa yazılır)
  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(s))
    } catch {
      /* yoksay */
    }
  }, [s])
  useEffect(() => {
    if (fromLink) {
      setParams({}, { replace: true })
      flash('Paylaşılan kadro açıldı')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromLink])

  const flash = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast(null), 2200)
  }

  const match = useMemo(() => toMatch(s), [s])
  const playerMap = useMemo(() => toPlayerMap(s), [s])
  const bench = useMemo(() => benchOf(s), [s])
  const onPitch = s.players.length - bench.length
  const hasStars = hasRatings(s)
  const isDesktop = useIsDesktop()
  /** Telefonda iki sekme (tasarım KK-B): oyuncular ya da saha. Kadro dağıtılmışsa saha ile açılır. */
  const [mTab, setMTab] = useState<'players' | 'pitch'>(() =>
    initial.teamA.slots.some(Boolean) || initial.teamB.slots.some(Boolean) ? 'pitch' : 'players',
  )
  /** Masaüstü: satırda açık oyuncu. Mobil: alttan açılan pencerede düzenlenen oyuncu. */
  const [openId, setOpenId] = useState<string | null>(null)
  const [sheetId, setSheetId] = useState<string | null>(null)
  const sheetIndex = sheetId ? s.players.findIndex((p) => p.id === sheetId) : -1
  const sheetPlayer = sheetIndex >= 0 ? s.players[sheetIndex] : undefined

  // ---- Oyuncu listesi ----
  const addNames = () => {
    const list = parseNames(names)
    if (!list.length) return
    const existing = new Set(s.players.map((p) => p.name.toLocaleLowerCase('tr')))
    const fresh = list.filter((n) => !existing.has(n.toLocaleLowerCase('tr'))).map(makePlayer)
    setS({ ...s, players: [...s.players, ...fresh] })
    setNames('')
    if (fresh.length < list.length) flash(`${list.length - fresh.length} isim zaten listede`)
  }
  const updatePlayer = (id: string, patch: Partial<LineupPlayer>) =>
    setS({ ...s, players: s.players.map((p) => (p.id === id ? { ...p, ...patch } : p)) })
  const removePlayer = (id: string) => {
    const clear = (t: Team): Team => ({ ...t, slots: t.slots.map((x) => (x === id ? null : x)) })
    setS({ ...s, players: s.players.filter((p) => p.id !== id), teamA: clear(s.teamA), teamB: clear(s.teamB) })
  }
  const clearAll = () => setS(newLineup(s.perSide))
  /** Grup üyesini listeye ekler ya da (zaten varsa) çıkarır; puanları ve kalecilik sitedeki verisinden gelir */
  const key = (n: string) => n.toLocaleLowerCase('tr')
  const inList = (p: Player) => s.players.find((x) => key(x.name) === key(p.name))
  const fromMember = (p: Player): LineupPlayer => {
    const pa = playerAttributes(data, p.id)
    const lp = makePlayer(p.name.slice(0, 24))
    lp.gk = p.position === 'KL'
    if (pa) lp.attrs = Object.fromEntries(ATTR_KEYS.map((k) => [k, Math.max(1, Math.min(10, Math.round(pa.attrs[k] / 10)))]))
    return lp
  }
  const toggleMember = (p: Player) => {
    const found = inList(p)
    if (found) removePlayer(found.id)
    else setS({ ...s, players: [...s.players, fromMember(p)] })
  }
  const addMembers = (ps: Player[]) => {
    const fresh = ps.filter((p) => !inList(p)).map(fromMember)
    if (fresh.length) setS({ ...s, players: [...s.players, ...fresh] })
  }

  // ---- Takımlar ----
  const setTeam = (side: TeamSide, patch: Partial<Team>) =>
    setS(side === 'A' ? { ...s, teamA: { ...s.teamA, ...patch } } : { ...s, teamB: { ...s.teamB, ...patch } })
  const doDistribute = (mode: 'auto' | 'random') => {
    if (s.players.length < 2) return flash('Önce en az 2 oyuncu ekle')
    const r = distribute(s, mode)
    setS(r.state)
    setMTab('pitch')
    flash(r.balanced ? 'Yıldızlara göre dengeli dağıtıldı' : 'Rastgele dağıtıldı')
  }
  const assign = (side: TeamSide, index: number, playerId: string | null) => {
    const key = side === 'A' ? 'teamA' : 'teamB'
    const strip = (t: Team): Team => ({ ...t, slots: t.slots.map((x) => (x === playerId ? null : x)) })
    const base = playerId ? { ...s, teamA: strip(s.teamA), teamB: strip(s.teamB) } : s
    const team = base[key]
    const slots = [...team.slots]
    slots[index] = playerId
    setS({ ...base, [key]: { ...team, slots } })
    setPicker(null)
  }

  // ---- Paylaşım ----
  const copyLink = async () => {
    const url = lineupShareUrl(encodeLineup(s))
    try {
      await navigator.clipboard.writeText(url)
      flash('Link kopyalandı')
    } catch {
      window.prompt('Linki kopyala:', url)
    }
  }
  const saveImage = async () => {
    if (onPitch === 0) return flash('Önce takımları dağıt')
    setBusy(true)
    try {
      const blob = await renderLineupPng(s)
      const r = await shareOrDownloadPng(blob, `kadro-${s.teamB.name}-${s.teamA.name}.png`.replace(/\s+/g, '-').toLocaleLowerCase('tr'))
      if (r === 'downloaded') flash('Görsel indirildi')
    } catch {
      flash('Görsel oluşturulamadı')
    } finally {
      setBusy(false)
    }
  }

  const pickerTeam = picker ? (picker.side === 'A' ? s.teamA : s.teamB) : null
  const pickerCurrent = picker && pickerTeam ? pickerTeam.slots[picker.index] : null

  // Sahadaki oyuncu görünümü: kişiye özel tercih, bu tarayıcıda hatırlanır
  const [display, setDisplay] = useState<PitchDisplay>(() => {
    try {
      const v = localStorage.getItem(VIEW_KEY)
      if (v && DISPLAYS.some((d) => d.id === v)) return v as PitchDisplay
    } catch {
      /* yoksay */
    }
    return 'shirt'
  })
  useEffect(() => {
    try {
      localStorage.setItem(VIEW_KEY, display)
    } catch {
      /* yoksay */
    }
  }, [display])
  // Kart görünümü için genel puan (0-99); puanlanmamış oyuncuda kart boş görünür
  const cardValues = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of s.players) {
      const v = scoreOf(p)
      if (v != null) m.set(p.id, Math.round(v * 10))
    }
    return m
  }, [s.players])

  return (
    <div className="px-4 pb-6 pt-4 lg:px-0">
      {/* Araç çubuğu (tasarım K1C) */}
      <section className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-2 border border-white/12 px-4 py-3.5">
        <h1 className="font-display text-2xl">KADRO KURUCU</h1>
        <span className="hidden h-6 w-px bg-white/15 sm:block" />
        <span className="text-xs text-muted">
          <b className="text-ink">
            {s.perSide}v{s.perSide}
          </b>{' '}
          · {s.players.length} oyuncu · {bench.length} yedek
        </span>
        <span className="ml-auto hidden gap-2 lg:flex">
          <button onClick={() => doDistribute('auto')} className={btnGhost}>
            {hasStars ? 'Dengeli dağıt' : 'Dağıt'}
          </button>
          <button onClick={copyLink} className={btnGhost}>
            <Icon name="link" size={15} /> Linki kopyala
          </button>
          <button onClick={saveImage} disabled={busy} className={btnGreen}>
            <Icon name="download" size={15} /> {busy ? 'Hazırlanıyor…' : 'Görsel kaydet'}
          </button>
        </span>
      </section>

      {/* Telefon: Oyuncular | Saha sekmeleri (tasarım KK-B) */}
      <div className="mb-4 grid grid-cols-2 border border-white/20 lg:hidden" role="tablist">
        {(['players', 'pitch'] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={mTab === t}
            onClick={() => setMTab(t)}
            className={`h-11 text-[11px] font-extrabold uppercase tracking-[0.14em] ${mTab === t ? 'bg-brand text-black' : 'text-white/60'}`}
          >
            {t === 'players' ? `Oyuncular · ${s.players.length}` : 'Saha'}
          </button>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[400px_minmax(0,1fr)] lg:items-start">
        {/* Sol: adım kutuları (tasarım K2A) */}
        <div className={`space-y-3 lg:block ${mTab === 'pitch' ? 'hidden' : ''}`}>
          <section className={box}>
            <StepTitle n={1} title="Kaça kaç?" />
            <div className="mt-3 flex flex-wrap gap-1">
              {PLAYERS_PER_SIDE_OPTIONS.map((n) => (
                <button
                  key={n}
                  onClick={() => setS(resizeLineup(s, n))}
                  className={`w-12 border py-1.5 text-xs ${s.perSide === n ? 'border-brand bg-brand font-extrabold text-black' : 'border-white/20 font-bold hover:border-white/40'}`}
                >
                  {n}v{n}
                </button>
              ))}
            </div>
          </section>

          <section className={box}>
            <div className="flex items-center justify-between">
              <StepTitle n={2} title="Oyuncular" />
              {s.players.length > 0 && (
                <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted">
                  {s.players.length} kişi · {s.perSide * 2} yer
                </span>
              )}
            </div>
            {myGroups.length > 0 && <GroupPicker groups={myGroups} members={(g) => membersOf(data, g)} isIn={(p) => !!inList(p)} onToggle={toggleMember} onAddAll={addMembers} />}
            <textarea
              value={names}
              onChange={(e) => setNames(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) addNames()
              }}
              rows={4}
              placeholder={'Her satıra bir isim yaz ya da WhatsApp listesini yapıştır:\nAhmet\nMehmet\nCan'}
              className="input mt-3 resize-y bg-bg"
            />
            <button onClick={addNames} disabled={!names.trim()} className={`${btnGhost} mt-2 w-full`}>
              <Icon name="plus" size={16} /> Listeye ekle
            </button>

            {s.players.length > 0 && (
              <>
                <p className="mt-4 text-xs text-muted">
                  Oyuncuya dokun: hız, şut, pas gibi özellikleri 10 üzerinden puanla, kaleciyi işaretle. Takımlar puanlara göre dengelenir.
                </p>
                {/* Oyuncu satırları (tasarım K3A) */}
                <ul className="-mx-4 mt-2 border-t border-line">
                  {s.players.map((p) => {
                    const open = isDesktop && openId === p.id
                    return (
                      <li key={p.id} className={`border-b border-line ${open ? 'bg-white/4' : ''}`}>
                        <PlayerRow player={p} open={open} onTap={() => (isDesktop ? setOpenId(open ? null : p.id) : setSheetId(p.id))} />
                        {open && (
                          <div className="pb-3 pl-[62px] pr-4">
                            <PlayerEditor player={p} onChange={(patch) => updatePlayer(p.id, patch)} />
                            <div className="mt-2 flex items-center gap-2 border-t border-line pt-2.5">
                              <GkToggle on={p.gk} onClick={() => updatePlayer(p.id, { gk: !p.gk })} />
                              <button onClick={() => removePlayer(p.id)} className="h-8 px-2.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-red-500 hover:bg-red-500/10">
                                Sil
                              </button>
                              <button onClick={() => setOpenId(null)} className="ml-auto h-8 bg-brand px-3.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-black hover:brightness-110">
                                Tamam
                              </button>
                            </div>
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ul>
                <button onClick={clearAll} className="mt-3 text-[10px] font-extrabold uppercase tracking-[0.12em] text-red-500 hover:underline">
                  Listeyi temizle
                </button>
              </>
            )}
          </section>

          <section className={box}>
            <StepTitle n={3} title="Takımlar" />
            <div className="mt-3 space-y-3">
              {(['B', 'A'] as TeamSide[]).map((side) => {
                const t = side === 'A' ? s.teamA : s.teamB
                return (
                  <div key={side} className="space-y-2">
                    <div className="flex gap-2">
                      <input value={t.name} maxLength={24} onChange={(e) => setTeam(side, { name: e.target.value })} className="input flex-1 bg-bg" aria-label="Takım adı" />
                      <select
                        value={t.formation.join('-')}
                        onChange={(e) => setTeam(side, { formation: e.target.value.split('-').map(Number), positions: [] })}
                        className="input w-28 bg-bg"
                        aria-label="Diziliş"
                      >
                        {FORMATIONS[s.perSide]!.map((f) => (
                          <option key={f.join('-')} value={f.join('-')}>
                            {formationLabel(f)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex gap-1.5">
                      {TEAM_COLORS.map((c) => (
                        <button
                          key={c}
                          onClick={() => setTeam(side, { color: c })}
                          className={`h-6 w-6 rounded-full border ${t.color === c ? 'ring-2 ring-brand ring-offset-2 ring-offset-bg' : 'border-white/20'}`}
                          style={{ background: c }}
                          aria-label={`Renk ${c}`}
                        />
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-1.5">
              <button onClick={() => doDistribute('auto')} className={btnGreen}>
                <Icon name="users" size={16} /> {hasStars ? 'Dengeli dağıt' : 'Dağıt'}
              </button>
              <button onClick={() => doDistribute('random')} className={btnGhost}>
                <Icon name="shuffle" size={16} /> Rastgele
              </button>
            </div>
          </section>
        </div>

        {/* Sağ: saha, gösterim seçici, takım gücü */}
        <div className={`space-y-4 lg:sticky lg:top-20 lg:block ${mTab === 'players' ? 'hidden' : ''}`}>
          <div className="relative mx-auto w-full max-w-md">
            <Pitch
              match={match}
              players={playerMap}
              editable
              display={display}
              cardValues={cardValues}
              onMove={(side, index, pos) =>
                setS((cur) => {
                  const m = moveOnPitch(toMatch(cur), side, index, pos)
                  return { ...cur, teamA: m.teamA, teamB: m.teamB }
                })
              }
              onSlotClick={(side, index) => setPicker({ side, index })}
            />
            <DisplaySwitch value={display} onChange={setDisplay} />
          </div>
          <p className="text-center text-xs text-muted">Oyuncuları sürükleyerek yerini değiştir; karşı yarıya bırakırsan takım değiştirir. Bir yere dokun: oyuncu seç.</p>

          {hasStars && s.teamA.slots.some(Boolean) && s.teamB.slots.some(Boolean) && <StrengthCompare s={s} />}

          {bench.length > 0 && (
            <div>
              <div className="mb-2 text-[10px] font-extrabold uppercase tracking-[0.16em] text-muted">Yedekler · {bench.length}</div>
              <div className="flex flex-wrap gap-1">
                {bench.map((p) => (
                  <span key={p.id} className="border border-line px-2.5 py-1 text-xs">
                    {p.name}
                    {p.gk && <b className="ml-1 text-amber-500">KL</b>}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Telefonda alta yapışık aksiyon çubuğu (tasarım K7B), iki sekmede de; masaüstünde aynı düğmeler üstteki çubukta */}
      <div className="sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-30 mt-4 grid grid-cols-[1fr_1fr_1.4fr] border-t-2 border-brand bg-surface lg:hidden">
        <button onClick={() => doDistribute('auto')} className="h-12 border-r border-line text-[10px] font-extrabold uppercase tracking-[0.12em]">
          ↻ Dağıt
        </button>
        <button onClick={copyLink} className="h-12 border-r border-line text-[10px] font-extrabold uppercase tracking-[0.12em]">
          Linki kopyala
        </button>
        <button onClick={saveImage} disabled={busy} className="h-12 bg-brand text-[11px] font-extrabold uppercase tracking-[0.12em] text-black disabled:opacity-60">
          {busy ? 'Hazırlanıyor…' : 'Görsel kaydet'}
        </button>
      </div>

      <Sheet open={!!picker} onClose={() => setPicker(null)} title={pickerCurrent ? 'Oyuncuyu değiştir' : 'Oyuncu seç'}>
        {picker && (
          <div className="space-y-1">
            {pickerCurrent && (
              <button onClick={() => assign(picker.side, picker.index, null)} className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-semibold text-red-500 hover:bg-red-500/10">
                <Icon name="close" size={18} /> Yedeğe al ({playerMap.get(pickerCurrent)?.name})
              </button>
            )}
            {bench.length === 0 && !pickerCurrent && <p className="px-3 py-4 text-sm text-muted">Yedekte oyuncu yok. Soldan oyuncu ekle.</p>}
            {bench.map((p) => (
              <button key={p.id} onClick={() => assign(picker.side, picker.index, p.id)} className="flex w-full items-center justify-between px-3 py-2.5 text-left text-sm hover:bg-surface-2">
                <span className="font-medium">
                  {p.name} {p.gk && <span className="text-xs font-bold text-amber-500">KL</span>}
                </span>
                {p.stars > 0 && <span className="text-xs text-amber-500">{'★'.repeat(p.stars)}</span>}
              </button>
            ))}
          </div>
        )}
      </Sheet>

      {sheetPlayer && (
        <Sheet open onClose={() => setSheetId(null)} title={`Oyuncu ${sheetIndex + 1} / ${s.players.length}`}>
          <PlayerDetail
            player={sheetPlayer}
            onChange={(patch) => updatePlayer(sheetPlayer.id, patch)}
            onRemove={() => {
              removePlayer(sheetPlayer.id)
              setSheetId(null)
            }}
            onPrev={() => setSheetId(s.players[(sheetIndex - 1 + s.players.length) % s.players.length]!.id)}
            onNext={() => setSheetId(s.players[(sheetIndex + 1) % s.players.length]!.id)}
          />
        </Sheet>
      )}

      {toast && (
        <div className="fixed inset-x-0 bottom-36 z-50 flex justify-center px-4 lg:bottom-8" role="status">
          <div className="bg-brand px-4 py-2 text-sm font-bold text-black shadow-lg">{toast}</div>
        </div>
      )}
    </div>
  )
}

const VIEW_KEY = 'halisaha:kadro-gorunum'
const box = 'border border-line bg-surface p-4'
const btnGhost =
  'inline-flex items-center justify-center gap-2 border border-white/20 px-4 py-2.5 text-[11px] font-extrabold uppercase tracking-[0.12em] transition hover:border-brand hover:text-brand disabled:opacity-40 disabled:pointer-events-none'
const btnGreen =
  'inline-flex items-center justify-center gap-2 bg-brand px-4 py-2.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-black transition hover:brightness-110 disabled:opacity-50'

/** Sahadaki görünüm seçenekleri ve ikonları */
const DISPLAYS: { id: PitchDisplay; label: string; icon: string }[] = [
  { id: 'shirt', label: 'Forma', icon: 'M8 3 L3 6 L5 11 L8 10 L8 21 L16 21 L16 10 L19 11 L21 6 L16 3 C15 5 9 5 8 3 Z' },
  { id: 'dot', label: 'Daire', icon: 'M12 3a9 9 0 100 18 9 9 0 000-18z' },
  { id: 'card', label: 'Kart', icon: 'M6 3h12v18H6zM9 8h6M9 12h6' },
  { id: 'pill', label: 'İsim', icon: 'M3 8h18v8H3zM7 12h.01' },
  { id: 'tile', label: 'Kart + isim', icon: 'M9 3h6v7H9zM3 13h18v7H3zM9 13v7' },
]

/** Saha köşesinde gösterim seçici (tasarım K6B) */
function DisplaySwitch({ value, onChange }: { value: PitchDisplay; onChange: (v: PitchDisplay) => void }) {
  return (
    <div className="absolute right-2 top-2 z-30 flex flex-col gap-0.5" role="radiogroup" aria-label="Oyuncu görünümü">
      {DISPLAYS.map((d) => (
        <button
          key={d.id}
          role="radio"
          aria-checked={value === d.id}
          aria-label={d.label}
          title={d.label}
          onClick={() => onChange(d.id)}
          className={`grid h-9 w-9 place-items-center ${value === d.id ? 'bg-brand text-black' : 'on-media bg-black/70 text-white hover:bg-black/85'}`}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d={d.icon} />
          </svg>
        </button>
      ))}
    </div>
  )
}

const initialsOf = (name: string) =>
  name
    .split(/[\s.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0]!.toLocaleUpperCase('tr'))
    .join('')

/** Genel güç (10 üzerinden); hiç puan yoksa null */
const scoreOf = (p: LineupPlayer) => (attrsOf(p) || p.stars > 0 ? powerOf(p) : null)

/** Baş harf rozeti: puanlıysa yeşil */
function Avatar({ player, size = 34 }: { player: LineupPlayer; size?: number }) {
  const rated = scoreOf(player) != null
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full text-[11px] font-extrabold ${rated ? 'bg-brand text-black' : 'bg-surface-2 text-muted'}`}
      style={{ width: size, height: size }}
    >
      {initialsOf(player.name)}
    </span>
  )
}

/** Liste satırı (tasarım K3A): avatar, isim, 6 özelliğin çubukları, genel puan. Satırın tamamı tıklanır. */
function PlayerRow({ player, open, onTap }: { player: LineupPlayer; open: boolean; onTap: () => void }) {
  const a = attrsOf(player)
  const score = scoreOf(player)
  return (
    <button onClick={onTap} aria-expanded={open} className="group flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-white/3">
      <Avatar player={player} />
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="flex items-center gap-1.5 truncate text-[13px] font-bold">
          {player.name}
          {player.gk && <span className="bg-amber-500 px-1 text-[9px] font-extrabold tracking-[0.08em] text-black">KL</span>}
        </span>
        {a ? (
          <span className="flex gap-[3px]" aria-hidden>
            {ATTR_ORDER.map((k) => (
              <span key={k} className="block h-1 w-[26px] bg-surface-2">
                <span className="block h-1 bg-brand" style={{ width: `${(a[k] ?? 0) * 10}%` }} />
              </span>
            ))}
          </span>
        ) : (
          <span className="text-[11px] text-muted">{score != null ? 'Genel puan · ayrıntı için dokun' : 'Puanlanmadı · dokun'}</span>
        )}
      </span>
      {score != null ? (
        <span className="font-display text-xl tabular-nums" style={{ color: ratingColor(score) }}>
          {score.toFixed(1)}
        </span>
      ) : (
        <span className="text-muted">–</span>
      )}
      <Icon name="edit" size={14} className={`shrink-0 ${open ? 'text-brand' : 'text-muted group-hover:text-ink'}`} />
    </button>
  )
}

/** Kaydırıcılar + hızlı genel puan (yıldız). Masaüstü satırında ve mobil pencerede ortak. */
function PlayerEditor({ player, onChange }: { player: LineupPlayer; onChange: (patch: Partial<LineupPlayer>) => void }) {
  const detailed = !!attrsOf(player)
  return (
    <div>
      {ATTR_ORDER.map((k) => (
        <AttrSlider key={k} label={ATTR_LABELS[k].long} value={player.attrs?.[k] ?? 0} onChange={(v) => onChange({ attrs: { ...player.attrs, [k]: v } })} />
      ))}
      <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-muted">
        {detailed ? (
          <>
            <span>Girilmeyen özellik genel puanı alır.</span>
            <button onClick={() => onChange({ attrs: undefined })} className="font-semibold text-red-500 hover:underline">
              Ayrıntıyı temizle
            </button>
          </>
        ) : (
          <>
            <span>Ya da hızlı genel puan:</span>
            <Stars value={player.stars} onChange={(v) => onChange({ stars: v })} />
          </>
        )}
      </div>
    </div>
  )
}

function GkToggle({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={`h-8 border px-3 text-[10px] font-extrabold uppercase tracking-[0.12em] ${on ? 'border-amber-500 bg-amber-500/15 text-amber-500' : 'border-line text-muted hover:text-ink'}`}
    >
      Kaleci
    </button>
  )
}

/** Mobilde alttan açılan pencerenin içeriği: başlık, hızlı oyuncu tipi, kaydırıcılar, kaleci/sil, önceki/sonraki */
function PlayerDetail({
  player,
  onChange,
  onRemove,
  onPrev,
  onNext,
}: {
  player: LineupPlayer
  onChange: (patch: Partial<LineupPlayer>) => void
  onRemove: () => void
  onPrev: () => void
  onNext: () => void
}) {
  const score = scoreOf(player)
  const preset = Object.entries(ATTR_PRESETS).find(([, v]) => ATTR_KEYS.every((k) => (player.attrs?.[k] ?? 0) === v[k]))?.[0]
  return (
    <div className="px-1">
      <div className="flex items-center gap-3 pb-3">
        <Avatar player={player} size={40} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-base font-extrabold">{player.name}</div>
          <div className="text-xs text-muted">
            {player.gk ? 'Kaleci · ' : ''}
            {attrsOf(player) ? 'Ayrıntılı puan' : score != null ? 'Genel puan' : 'Henüz puanlanmadı'}
          </div>
        </div>
        <span className="font-display text-3xl tabular-nums" style={{ color: score != null ? ratingColor(score) : undefined }}>
          {score != null ? score.toFixed(1) : '–'}
        </span>
      </div>

      <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
        {Object.entries(ATTR_PRESETS).map(([name, v]) => (
          <button
            key={name}
            onClick={() => onChange({ attrs: { ...v } })}
            className={`h-7 shrink-0 border px-2.5 text-[11px] font-bold ${preset === name ? 'border-brand bg-brand text-black' : 'border-line text-muted'}`}
          >
            {name}
          </button>
        ))}
      </div>

      <PlayerEditor player={player} onChange={onChange} />

      <div className="mt-3 flex items-center gap-2 border-t border-line pt-3">
        <GkToggle on={player.gk} onClick={() => onChange({ gk: !player.gk })} />
        <button onClick={onRemove} className="h-8 px-2.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-red-500">
          Sil
        </button>
        <button onClick={onPrev} aria-label="Önceki oyuncu" className="ml-auto grid h-10 w-11 place-items-center border border-line">
          ←
        </button>
        <button onClick={onNext} className={`${btnGreen} h-10 py-0`}>
          Sonraki →
        </button>
      </div>
    </div>
  )
}

/** Koyu zeminde görünmeyecek kadar koyu takım rengi yerine gri */
const visible = (c: string) => (c === '#111827' ? '#9aa0a6' : c)

/** İki takımın güçleri (tasarım K7B): büyük VS rakamları, denge durumu, özellik farkları */
function StrengthCompare({ s }: { s: LineupState }) {
  const a = teamStrength(s, s.teamA)
  const b = teamStrength(s, s.teamB)
  const diff = Math.abs(a.power - b.power)
  const balanced = diff < 0.3
  const head = (t: Team, right?: boolean) => (
    <div className={`min-w-0 ${right ? 'text-right' : ''}`}>
      <span className="inline-block h-3.5 w-3.5 border border-white/20" style={{ background: t.color }} />
      <span className="mt-2 block truncate text-xs font-bold">{t.name}</span>
    </div>
  )
  return (
    <div className="border border-white/15 p-5">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        {head(s.teamB)}
        <div className="font-display text-[44px] tabular-nums">
          {b.power.toFixed(1)}
          <span className="text-[28px] text-white/30"> / </span>
          {a.power.toFixed(1)}
        </div>
        {head(s.teamA, true)}
      </div>
      <div className={`mt-3 text-center text-[11px] font-extrabold uppercase tracking-[0.14em] ${balanced ? 'text-brand' : 'text-amber-500'}`}>
        {balanced ? 'Dengeli' : 'Dengesiz'} · fark {diff.toFixed(1)}
      </div>
      <div className="mt-4 flex flex-wrap justify-center gap-1.5 text-[11px]">
        {ATTR_ORDER.map((k) => {
          const d = a.attrs[k] - b.attrs[k]
          const even = Math.abs(d) < 0.05
          return (
            <span key={k} className="border border-line px-2 py-1">
              {ATTR_LABELS[k].long}{' '}
              <b style={{ color: even ? '#9aa0a6' : visible(d > 0 ? s.teamA.color : s.teamB.color) }}>{even ? '=' : `+${Math.abs(d).toFixed(1)}`}</b>
            </span>
          )
        })}
      </div>
    </div>
  )
}

function StepTitle({ n, title }: { n: number; title: string }) {
  return (
    <h2 className="flex items-center gap-2.5 text-[11px] font-extrabold uppercase tracking-[0.16em]">
      <span className="font-display text-xl text-brand">{String(n).padStart(2, '0')}</span>
      {title}
    </h2>
  )
}

function Stars({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <span className="flex" role="radiogroup" aria-label="Güç">
      {[1, 2, 3, 4, 5].map((i) => (
        <button
          key={i}
          role="radio"
          aria-checked={value === i}
          onClick={() => onChange(value === i ? 0 : i)}
          className={`px-px text-base leading-none ${i <= value ? 'text-amber-400' : 'text-white/20 hover:text-amber-200'}`}
          aria-label={`${i} yıldız`}
        >
          ★
        </button>
      ))}
    </span>
  )
}

/** Giriş yapmış üye için isteğe bağlı: grubundan oyuncu seç (çipe dokun = ekle / çıkar). Grup seçmeden de kadro kurulabilir. */
function GroupPicker({
  groups,
  members,
  isIn,
  onToggle,
  onAddAll,
}: {
  groups: Group[]
  members: (g: Group) => Player[]
  isIn: (p: Player) => boolean
  onToggle: (p: Player) => void
  onAddAll: (ps: Player[]) => void
}) {
  const [gid, setGid] = useState('')
  const g = groups.find((x) => x.id === gid)
  const list = g ? members(g) : []
  const added = list.filter(isIn).length
  return (
    <div className="mt-3 border border-white/12 p-3">
      <label className="flex items-center gap-2">
        <span className="shrink-0 text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">Grubundan ekle</span>
        <select value={gid} onChange={(e) => setGid(e.target.value)} className="input min-w-0 flex-1 bg-bg py-2 text-sm">
          <option value="">Seçme, isimleri kendim yazacağım</option>
          {groups.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </label>
      {g && (
        <>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {list.map((p) => {
              const on = isIn(p)
              return (
                <button
                  key={p.id}
                  onClick={() => onToggle(p)}
                  aria-pressed={on}
                  className={`border px-2.5 py-1.5 text-xs ${on ? 'border-brand bg-brand font-bold text-black' : 'border-white/20 font-semibold text-white/75 hover:border-white/40'}`}
                >
                  {on ? '✓ ' : ''}
                  {p.name}
                  {p.position === 'KL' ? ' · KL' : ''}
                </button>
              )
            })}
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-3 text-[11px] text-muted">
            <span>
              {added}/{list.length} listede · puanları sitedeki oylardan gelir
            </span>
            {added < list.length && (
              <button onClick={() => onAddAll(list)} className="shrink-0 font-extrabold uppercase tracking-[0.12em] text-brand hover:underline">
                Hepsini ekle
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
