import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { useStore } from '../store/StoreContext'
import { REMOTE } from '../lib/supabase'
import { Icon } from '../components/ui'
import ArenaCanvas, { SIDE_COLOR, SIDE_NAME, type Frame } from '../components/arena/ArenaCanvas'
import TouchControls from '../components/arena/TouchControls'
import { createGame, removePlayer, step, winner, TICK_HZ, type GameState, type Input, type Settings, type Side } from '../lib/arena/physics'
import { toSnapshot, type ClientMsg, type HostMsg, type Member, type Snapshot } from '../lib/arena/protocol'
import { hostRoom, joinRoom, newPeerId, type ClientNet } from '../lib/arena/net'

/**
 * Halısaha Arena: grup arkadaşlarıyla tepeden bakışlı mini maç.
 * Odayı kuran kişinin tarayıcısı fiziği hesaplar ve durumu yayınlar; diğerleri tuş girişlerini yollar.
 * Kurucu sayfayı kapatırsa oda kapanır.
 */

interface Me {
  playerId: string
  name: string
  number: number
}

export default function ArenaPage() {
  const { oda } = useParams()
  const [params] = useSearchParams()
  const loc = useLocation()
  const { data } = useStore()
  const groupId = params.get('grup')
  const backTo = groupId ? `/grup/${groupId}` : '/gruplarim'
  const isHost = !!(loc.state as { host?: boolean } | null)?.host
  const player = data.players.find((p) => p.id === data.currentUserId)

  if (!REMOTE || !oda || !player)
    return (
      <div className="fixed inset-0 grid place-items-center bg-slate-950 p-6 text-center text-white">
        <div>
          <p className="font-semibold">Mini maç için internet bağlantılı site gerekiyor.</p>
          <Link to={backTo} className="mt-4 inline-block text-sm text-white/70 underline">Geri dön</Link>
        </div>
      </div>
    )

  const me: Me = { playerId: player.id, name: player.name.split(/\s+/)[0] ?? player.name, number: player.number }
  return <Arena key={`${oda}-${isHost}`} room={oda} isHost={isHost} me={me} backTo={backTo} groupId={groupId} />
}

type Ticker = () => void

/** 60 Hz tetikleyici. Worker zamanlayıcısı arka plandaki sekmede ana sayfanınkinden daha az yavaşlatılır. */
const startTicker = (fn: Ticker): (() => void) => {
  try {
    const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${1000 / TICK_HZ})`], { type: 'text/javascript' }))
    const w = new Worker(url)
    w.onmessage = fn
    return () => {
      w.terminate()
      URL.revokeObjectURL(url)
    }
  } catch {
    const id = window.setInterval(fn, 1000 / TICK_HZ)
    return () => window.clearInterval(id)
  }
}

const unit = (n: unknown) => {
  const v = Number(n)
  return Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0
}

const frameFromGame = (g: GameState, members: Member[], myId: string): Frame => {
  const byId = new Map(members.map((m) => [m.peerId, m]))
  return {
    ball: g.ball,
    players: g.players.map((p) => ({
      id: p.id,
      x: p.x,
      y: p.y,
      kicking: p.kicking,
      side: p.side,
      number: byId.get(p.id)?.number ?? 0,
      name: byId.get(p.id)?.name ?? '',
      me: p.id === myId,
    })),
    score: [g.score.A, g.score.B],
    timeLeft: g.timeLeft,
    overtime: g.overtime,
    phase: g.phase,
    phaseT: g.phaseT,
    lastGoal: g.lastGoal,
  }
}

/** İki anlık görüntü arasında ara kare (k: 0..1) */
const frameFromSnapshots = (a: Snapshot, b: Snapshot, k: number, members: Member[], myId: string, myKick: boolean): Frame => {
  const byId = new Map(members.map((m) => [m.peerId, m]))
  const prev = new Map(a.p.map((p) => [p[0], p]))
  const lerp = (x: number, y: number) => x + (y - x) * k
  return {
    ball: { x: lerp(a.b[0], b.b[0]), y: lerp(a.b[1], b.b[1]) },
    players: b.p.flatMap(([id, x, y, kick]) => {
      const m = byId.get(id)
      if (!m || m.side === 'S') return []
      const p0 = prev.get(id) ?? [id, x, y, kick]
      const mine = id === myId
      return [{ id, x: lerp(p0[1], x), y: lerp(p0[2], y), kicking: mine ? myKick : kick === 1, side: m.side, number: m.number, name: m.name, me: mine }]
    }),
    score: b.score,
    timeLeft: b.timeLeft,
    overtime: b.overtime,
    phase: b.phase,
    phaseT: b.phaseT,
    lastGoal: b.lastGoal,
  }
}

/** Ekranda gösterilen geriden gelme payı (tik); ağ dalgalanmasını yumuşatır */
const INTERP_TICKS = 5

interface HostApi {
  setSide: (peerId: string, side: Side | 'S') => void
  setSettings: (s: Settings) => void
  start: () => void
  toLobby: () => void
}

type Result = { score: [number, number]; win: Side | null }

function Arena({ room, isHost, me, backTo, groupId }: { room: string; isHost: boolean; me: Me; backTo: string; groupId: string | null }) {
  const [myId] = useState(newPeerId)
  const [connected, setConnected] = useState(isHost)
  const [slow, setSlow] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [members, setMembers] = useState<Member[]>([])
  const [settings, setSettings] = useState<Settings>({ minutes: 3, scoreLimit: 3 })
  const [playing, setPlaying] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  const [ping, setPing] = useState<number | null>(null)
  const [copied, setCopied] = useState(false)

  const membersRef = useRef<Member[]>([])
  const keys = useRef<Input>({ dx: 0, dy: 0, kick: false })
  const touch = useRef<Input>({ dx: 0, dy: 0, kick: false })
  const frame = useRef<() => Frame | null>(() => null)
  const hostApi = useRef<HostApi | null>(null)
  const client = useRef<ClientNet | null>(null)

  /** Klavye ve dokunmatik girişin birleşimi */
  const readInput = (): Input => ({
    dx: unit(keys.current.dx + touch.current.dx),
    dy: unit(keys.current.dy + touch.current.dy),
    kick: keys.current.kick || touch.current.kick,
  })
  const readRef = useRef(readInput)
  readRef.current = readInput

  // ---- Kurucu: oda, fizik döngüsü, yayın ----
  useEffect(() => {
    if (!isHost) return
    let list: Member[] = [{ peerId: myId, playerId: me.playerId, name: me.name, number: me.number, side: 'A' }]
    let cfg: Settings = { minutes: 3, scoreLimit: 3 }
    let game: GameState | null = null
    let shownOver = false
    const inputs = new Map<string, Input>()

    const push = () => {
      membersRef.current = list
      setMembers(list)
      setSettings(cfg)
      setPlaying(!!game)
      net.broadcast({ t: 'lobby', members: list, settings: cfg, playing: !!game } satisfies HostMsg, true)
    }
    const autoSide = (): Side | 'S' => {
      if (game) return 'S'
      const a = list.filter((m) => m.side === 'A').length
      const b = list.filter((m) => m.side === 'B').length
      return a <= b ? 'A' : 'B'
    }
    const net = hostRoom(room, myId, {
      onPeerOpen: () => {},
      onMessage: (pid, raw) => {
        const m = raw as ClientMsg
        if (m.t === 'hello') {
          const old = list.find((x) => x.peerId === pid)
          const member: Member = { peerId: pid, playerId: String(m.playerId), name: String(m.name).slice(0, 20), number: Math.trunc(Number(m.number)) || 0, side: old?.side ?? autoSide() }
          list = [...list.filter((x) => x.peerId !== pid), member]
          push()
        } else if (m.t === 'side') {
          if (game || !['A', 'B', 'S'].includes(m.side)) return
          list = list.map((x) => (x.peerId === pid ? { ...x, side: m.side } : x))
          push()
        } else if (m.t === 'i') {
          inputs.set(pid, { dx: unit(m.dx), dy: unit(m.dy), kick: m.k === 1 })
        } else if (m.t === 'ping') {
          net.send(pid, { t: 'pong', c: m.c } satisfies HostMsg, false)
        }
      },
      onPeerClose: (pid) => {
        list = list.filter((x) => x.peerId !== pid)
        inputs.delete(pid)
        if (game) removePlayer(game, pid)
        push()
      },
    })

    hostApi.current = {
      setSide: (pid, side) => {
        if (game) return
        list = list.map((x) => (x.peerId === pid ? { ...x, side } : x))
        push()
      },
      setSettings: (s) => {
        cfg = s
        push()
      },
      start: () => {
        const roster = list.flatMap((m) => (m.side === 'S' ? [] : [{ id: m.peerId, side: m.side }]))
        if (!roster.length) return
        inputs.clear()
        game = createGame(roster, cfg)
        push()
      },
      toLobby: () => {
        game = null
        shownOver = false
        setResult(null)
        push()
      },
    }
    push()

    const dt = 1000 / TICK_HZ
    let last = performance.now()
    let acc = 0
    const stop = startTicker(() => {
      const now = performance.now()
      acc = Math.min(acc + now - last, dt * 10)
      last = now
      while (acc >= dt) {
        acc -= dt
        if (!game) continue
        inputs.set(myId, readRef.current())
        step(game, inputs)
        if (game.tick % 2 === 0) net.broadcast({ t: 's', s: toSnapshot(game) } satisfies HostMsg, false)
        const over = game.phase === 'over'
        if (over !== shownOver) {
          shownOver = over
          setResult(over ? { score: [game.score.A, game.score.B], win: winner(game) } : null)
        }
      }
    })
    frame.current = () => (game ? frameFromGame(game, list, myId) : null)

    return () => {
      stop()
      net.close()
      hostApi.current = null
      frame.current = () => null
    }
  }, [isHost, room, myId, me.playerId, me.name, me.number])

  // ---- Katılımcı: bağlantı, ara kareler, giriş gönderimi ----
  useEffect(() => {
    if (isHost) return
    const dt = 1000 / TICK_HZ
    const buf: Snapshot[] = []
    let offset: number | null = null
    let shownOver = false
    const slowTimer = window.setTimeout(() => setSlow(true), 10000)

    const net = joinRoom(room, myId, {
      onOpen: () => {
        window.clearTimeout(slowTimer)
        setConnected(true)
        setSlow(false)
        net.send({ t: 'hello', playerId: me.playerId, name: me.name, number: me.number } satisfies ClientMsg, true)
      },
      onMessage: (raw) => {
        const m = raw as HostMsg
        if (m.t === 'lobby') {
          membersRef.current = m.members
          setMembers(m.members)
          setSettings(m.settings)
          setPlaying(m.playing)
          if (!m.playing) {
            buf.length = 0
            shownOver = false
            setResult(null)
          }
        } else if (m.t === 's') {
          const s = m.s
          const newest = buf[buf.length - 1]
          // Yeni maç başladıysa (tik sıfırlandı) eski görüntüleri at
          if (newest && s.tick < newest.tick - 120) buf.length = 0
          const now = performance.now()
          const o = now - s.tick * dt
          offset = offset === null || Math.abs(o - offset) > 250 ? o : offset + (o - offset) * 0.05
          // Paketler sırasız gelebilir: tike göre yerine koy
          let i = buf.length
          while (i > 0 && buf[i - 1]!.tick > s.tick) i--
          if (buf[i - 1]?.tick !== s.tick) buf.splice(i, 0, s)
          if (buf.length > 40) buf.splice(0, buf.length - 40)
          const over = s.phase === 'over'
          if (over !== shownOver) {
            shownOver = over
            setResult(over ? { score: s.score, win: s.score[0] > s.score[1] ? 'A' : s.score[1] > s.score[0] ? 'B' : null } : null)
          }
        } else if (m.t === 'pong') {
          setPing(Math.round(performance.now() - m.c))
        } else if (m.t === 'kicked') {
          setError(m.reason)
        }
      },
      onClose: () => {
        setConnected(false)
        setError('Oda kurucusu ayrıldı ya da bağlantı koptu.')
      },
    })
    client.current = net

    frame.current = () => {
      if (!buf.length || offset === null) return null
      const rt = (performance.now() - offset) / dt - INTERP_TICKS
      let a = buf[buf.length - 1]!
      let b = a
      for (let i = 0; i < buf.length - 1; i++) {
        if (buf[i]!.tick <= rt && buf[i + 1]!.tick > rt) {
          a = buf[i]!
          b = buf[i + 1]!
          // Artık gerekmeyen eski görüntüleri bırak
          if (i > 1) buf.splice(0, i - 1)
          break
        }
      }
      if (rt < buf[0]!.tick) a = b = buf[0]!
      const k = b.tick === a.tick ? 0 : (rt - a.tick) / (b.tick - a.tick)
      return frameFromSnapshots(a, b, k, membersRef.current, myId, readRef.current().kick)
    }

    const sendInput = window.setInterval(() => {
      const i = readRef.current()
      net.send({ t: 'i', dx: Math.round(i.dx * 100) / 100, dy: Math.round(i.dy * 100) / 100, k: i.kick ? 1 : 0 } satisfies ClientMsg, false)
    }, 1000 / 30)
    const sendPing = window.setInterval(() => net.send({ t: 'ping', c: performance.now() } satisfies ClientMsg, false), 2000)

    return () => {
      window.clearTimeout(slowTimer)
      window.clearInterval(sendInput)
      window.clearInterval(sendPing)
      net.close()
      client.current = null
      frame.current = () => null
    }
  }, [isHost, room, myId, me.playerId, me.name, me.number])

  // ---- Klavye: ok tuşları / WASD, şut: Boşluk / X / Shift ----
  useEffect(() => {
    const pressed = new Set<string>()
    const update = () => {
      const has = (...c: string[]) => c.some((x) => pressed.has(x))
      keys.current.dx = (has('ArrowRight', 'KeyD') ? 1 : 0) - (has('ArrowLeft', 'KeyA') ? 1 : 0)
      keys.current.dy = (has('ArrowDown', 'KeyS') ? 1 : 0) - (has('ArrowUp', 'KeyW') ? 1 : 0)
      keys.current.kick = has('Space', 'KeyX', 'ShiftLeft', 'ShiftRight')
    }
    const GAME_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyX', 'ShiftLeft', 'ShiftRight'])
    const down = (e: KeyboardEvent) => {
      if (!GAME_KEYS.has(e.code)) return
      if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return
      e.preventDefault()
      pressed.add(e.code)
      update()
    }
    const up = (e: KeyboardEvent) => {
      if (!pressed.delete(e.code)) return
      update()
    }
    const blur = () => {
      pressed.clear()
      update()
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [])

  // Maç başlarken odaktaki düğmeyi bırak: Boşluk tuşu onu tetiklemesin
  useEffect(() => {
    if (playing && document.activeElement instanceof HTMLElement) document.activeElement.blur()
  }, [playing])

  const mine = members.find((m) => m.peerId === myId)
  const chooseSide = (side: Side | 'S') => {
    if (isHost) hostApi.current?.setSide(myId, side)
    else client.current?.send({ t: 'side', side } satisfies ClientMsg, true)
  }
  const invite = async () => {
    const link = `${window.location.origin}${window.location.pathname}#/arena/${room}${groupId ? `?grup=${groupId}` : ''}`
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> }
    if (nav.share && matchMedia('(pointer: coarse)').matches) {
      await nav.share({ title: 'Mini maç', text: 'Mini maça gel, oda açık:', url: link }).catch(() => {})
      return
    }
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Oda linkini kopyala:', link)
    }
  }
  const isTouch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches

  if (error)
    return (
      <Screen>
        <div className="text-center">
          <p className="font-semibold">{error}</p>
          <Link to={backTo} className="btn-primary mt-5 inline-flex">Geri dön</Link>
        </div>
      </Screen>
    )

  if (!connected)
    return (
      <Screen>
        <div className="max-w-sm text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-white/20 border-t-white" />
          <p className="font-semibold">Odaya bağlanılıyor…</p>
          {slow && (
            <p className="mt-3 text-sm text-white/70">
              Hâlâ bağlanılamadı. Oda kurucusunun sayfası açık mı? Mobil veride bazı operatörler doğrudan bağlantıya izin vermeyebilir; Wi-Fi ile dene.
            </p>
          )}
          <Link to={backTo} className="mt-5 inline-block text-sm text-white/70 underline">Vazgeç</Link>
        </div>
      </Screen>
    )

  if (playing)
    return (
      <div className="fixed inset-0 select-none overflow-hidden bg-slate-950 text-white">
        <ArenaCanvas getFrame={() => frame.current()} />
        <div className="absolute left-2 top-2 flex items-center gap-2">
          {isHost ? (
            <button onClick={() => hostApi.current?.toLobby()} className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20">
              Maçı bitir
            </button>
          ) : (
            <Link to={backTo} className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20">Ayrıl</Link>
          )}
          {mine?.side === 'S' && <span className="rounded-lg bg-white/10 px-2 py-1.5 text-xs">İzliyorsun</span>}
        </div>
        {!isHost && ping !== null && (
          <span className={`absolute right-2 top-2 rounded-lg bg-black/40 px-2 py-1 font-mono text-xs ${ping > 150 ? 'text-amber-300' : 'text-white/70'}`}>{ping} ms</span>
        )}
        {isTouch && mine && mine.side !== 'S' && <TouchControls input={touch.current} />}
        {isTouch && (
          <div className="pointer-events-none absolute inset-x-0 bottom-24 hidden justify-center portrait:flex">
            <span className="rounded-full bg-black/60 px-3 py-1.5 text-xs">Daha geniş saha için telefonu yan çevir</span>
          </div>
        )}
        {result && (
          <div className="absolute inset-0 grid place-items-center bg-black/55">
            <div className="rounded-2xl bg-slate-900 p-6 text-center shadow-2xl">
              <p className="text-sm text-white/60">Maç bitti</p>
              <p className="mt-1 text-4xl font-black">
                <span style={{ color: SIDE_COLOR.A }}>{result.score[0]}</span> – <span style={{ color: SIDE_COLOR.B }}>{result.score[1]}</span>
              </p>
              <p className="mt-2 font-semibold">{result.win ? `${SIDE_NAME[result.win]} takım kazandı` : 'Berabere'}</p>
              {isHost ? (
                <button onClick={() => hostApi.current?.toLobby()} className="btn-primary mt-5">Lobiye dön</button>
              ) : (
                <p className="mt-4 text-xs text-white/60">Kurucu lobiye dönünce yeni maç kurulur.</p>
              )}
            </div>
          </div>
        )}
      </div>
    )

  // ---- Lobi ----
  const column = (side: Side | 'S', title: string, color: string) => {
    const list = members.filter((m) => m.side === side)
    return (
      <div className="flex min-h-40 flex-col rounded-2xl border border-white/10 bg-white/5 p-3">
        <div className="mb-2 flex items-center gap-2 text-sm font-bold">
          <span className="h-3 w-3 rounded-full" style={{ background: color }} />
          {title}
          <span className="text-white/50">{list.length}</span>
        </div>
        <div className="flex-1 space-y-1.5">
          {list.map((m) => (
            <button
              key={m.peerId}
              disabled={!isHost}
              onClick={() => hostApi.current?.setSide(m.peerId, m.side === 'A' ? 'B' : m.side === 'B' ? 'S' : 'A')}
              title={isHost ? 'Takımını değiştirmek için dokun' : undefined}
              className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-sm ${m.peerId === myId ? 'bg-white/15 font-semibold' : 'bg-white/5'} ${isHost ? 'hover:bg-white/20' : ''}`}
            >
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold" style={{ background: side === 'S' ? '#475569' : color }}>
                {m.number}
              </span>
              <span className="truncate">{m.name}</span>
              {m.peerId === myId && <span className="ml-auto text-[10px] text-white/50">sen</span>}
            </button>
          ))}
        </div>
        {mine && mine.side !== side && (
          <button onClick={() => chooseSide(side)} className="mt-2 rounded-xl border border-white/15 py-1.5 text-xs font-semibold text-white/80 hover:bg-white/10">
            {side === 'S' ? 'İzleyici ol' : 'Bu takıma geç'}
          </button>
        )}
      </div>
    )
  }
  const onField = members.filter((m) => m.side !== 'S').length
  const setCfg = (patch: Partial<Settings>) => hostApi.current?.setSettings({ ...settings, ...patch })

  return (
    <div className="fixed inset-0 overflow-y-auto bg-slate-950 text-white">
      <div className="mx-auto max-w-3xl p-4">
        <div className="flex items-center gap-3">
          <Link to={backTo} className="grid h-9 w-9 place-items-center rounded-full bg-white/10 hover:bg-white/20" aria-label="Geri">
            <Icon name="back" />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-extrabold">Mini maç</h1>
            <p className="text-xs text-white/60">{isHost ? 'Odayı sen kurdun. Maç bitene kadar bu sayfayı açık tut.' : 'Kurucunun maçı başlatması bekleniyor.'}</p>
          </div>
          <button onClick={invite} className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-sm font-semibold hover:bg-white/20">
            <Icon name={copied ? 'check' : 'link'} size={16} />
            {copied ? 'Kopyalandı' : 'Davet et'}
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {column('A', SIDE_NAME.A, SIDE_COLOR.A)}
          {column('S', 'İzleyiciler', '#64748b')}
          {column('B', SIDE_NAME.B, SIDE_COLOR.B)}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-4 rounded-2xl border border-white/10 bg-white/5 p-4 text-sm">
          <label className="flex items-center gap-2">
            Süre
            <select
              disabled={!isHost}
              value={settings.minutes}
              onChange={(e) => setCfg({ minutes: Number(e.target.value) })}
              className="rounded-lg bg-slate-800 px-2 py-1.5 disabled:opacity-70"
            >
              {[2, 3, 5, 10].map((n) => <option key={n} value={n}>{n} dk</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2">
            Gol sınırı
            <select
              disabled={!isHost}
              value={settings.scoreLimit}
              onChange={(e) => setCfg({ scoreLimit: Number(e.target.value) })}
              className="rounded-lg bg-slate-800 px-2 py-1.5 disabled:opacity-70"
            >
              {[3, 5, 7, 0].map((n) => <option key={n} value={n}>{n ? n : 'Yok'}</option>)}
            </select>
          </label>
          {isHost && (
            <button onClick={() => hostApi.current?.start()} disabled={!onField} className="btn-primary ml-auto disabled:opacity-50">
              Maçı başlat
            </button>
          )}
        </div>

        <div className="mt-5 text-xs leading-relaxed text-white/55">
          <p><b className="text-white/80">Bilgisayar:</b> ok tuşları ya da WASD ile koş, Boşluk / X ile şut.</p>
          <p><b className="text-white/80">Telefon:</b> ekranın sol yarısında parmağını kaydır, sağdaki ŞUT düğmesine bas.</p>
          {isHost && <p className="mt-2">Oyunculara dokunarak takımlarını değiştirebilirsin.</p>}
        </div>
      </div>
    </div>
  )
}

const Screen = ({ children }: { children: ReactNode }) => (
  <div className="fixed inset-0 grid place-items-center bg-slate-950 p-6 text-white">{children}</div>
)
