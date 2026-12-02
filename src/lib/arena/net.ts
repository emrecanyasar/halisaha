import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from '../supabase'

/**
 * Arena bağlantısı: cihazlar WebRTC ile doğrudan bağlanır (oyun verisi sunucudan geçmez).
 * Supabase Realtime yalnızca tanışma (offer / answer / ICE) için kullanılır; tablo gerekmez.
 *
 * Her bağlantıda iki veri kanalı vardır:
 *  - 'r' güvenilir, sıralı: lobi, takım değişimi
 *  - 'u' güvenilmez, sırasız: oyun durumu ve tuş girişleri (geç kalan paket beklenmez)
 */

const ICE: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }]

type Signal =
  | { kind: 'hello'; from: string }
  | { kind: 'offer'; from: string; to: string; sdp: RTCSessionDescriptionInit }
  | { kind: 'answer'; from: string; to: string; sdp: RTCSessionDescriptionInit }
  | { kind: 'ice'; from: string; to: string; cand: RTCIceCandidateInit }

interface Peer {
  pc: RTCPeerConnection
  r: RTCDataChannel
  u: RTCDataChannel
  /** Uzak açıklama gelmeden önce ulaşan ICE adayları */
  queued: RTCIceCandidateInit[]
  open: boolean
  born: number
}

export const newPeerId = () => Math.random().toString(36).slice(2, 10)
export const newRoomId = () => Math.random().toString(36).slice(2, 8)

const makePeer = (onSignal: (cand: RTCIceCandidateInit) => void): Peer => {
  const pc = new RTCPeerConnection({ iceServers: ICE })
  // Kanallar iki tarafta aynı kimlikle önceden tanımlı: ek el sıkışma gerekmez
  const r = pc.createDataChannel('r', { negotiated: true, id: 0, ordered: true })
  const u = pc.createDataChannel('u', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 })
  pc.onicecandidate = (e) => e.candidate && onSignal(e.candidate.toJSON())
  return { pc, r, u, queued: [], open: false, born: Date.now() }
}

interface SignalChannel {
  send: (s: Signal) => void
  close: () => void
}

/** Kapanmakta olan kanallar: Supabase aynı adlı kanalı kapanış bitmeden yeniden verir, bu yüzden beklenir */
const closing = new Map<string, Promise<unknown>>()

const openChannel = (room: string, peerId: string, onSignal: (s: Signal) => void, onSubscribed?: () => void): SignalChannel => {
  const sb = supabase
  if (!sb) throw new Error('Supabase bağlı değil')
  const topic = `arena-${room}`
  let ch: RealtimeChannel | null = null
  let closed = false
  void (closing.get(topic) ?? Promise.resolve()).then(() => {
    if (closed) return
    ch = sb.channel(topic, { config: { broadcast: { self: false } } })
    ch.on('broadcast', { event: 'sig' }, ({ payload }) => {
      const s = payload as Signal
      if ('to' in s && s.to !== peerId) return
      onSignal(s)
    })
    ch.subscribe((status) => status === 'SUBSCRIBED' && onSubscribed?.())
  })
  return {
    send: (s) => void ch?.send({ type: 'broadcast', event: 'sig', payload: s }),
    close: () => {
      closed = true
      if (!ch) return
      const p = sb.removeChannel(ch).catch(() => {})
      closing.set(topic, p)
      void p.then(() => closing.get(topic) === p && closing.delete(topic))
    },
  }
}

const send = (ch: SignalChannel, s: Signal) => ch.send(s)

const applyIce = async (p: Peer, cand: RTCIceCandidateInit) => {
  if (!p.pc.remoteDescription) p.queued.push(cand)
  else await p.pc.addIceCandidate(cand).catch(() => {})
}
const flushIce = async (p: Peer) => {
  for (const c of p.queued.splice(0)) await p.pc.addIceCandidate(c).catch(() => {})
}

const wireChannels = (p: Peer, onOpen: () => void, onMessage: (data: unknown) => void, onClose: () => void) => {
  const parse = (e: MessageEvent) => {
    try {
      onMessage(JSON.parse(e.data as string))
    } catch {
      /* bozuk paket: yok say */
    }
  }
  p.r.onmessage = parse
  p.u.onmessage = parse
  p.r.onopen = () => {
    p.open = true
    onOpen()
  }
  let closed = false
  const close = () => {
    if (closed) return
    closed = true
    p.open = false
    onClose()
  }
  p.r.onclose = close
  p.pc.onconnectionstatechange = () => {
    if (p.pc.connectionState === 'failed' || p.pc.connectionState === 'closed') close()
  }
}

const sendOn = (p: Peer, msg: unknown, reliable: boolean) => {
  const dc = reliable ? p.r : p.u
  if (p.open && dc.readyState === 'open') dc.send(JSON.stringify(msg))
}

export interface HostNet {
  send: (peerId: string, msg: unknown, reliable: boolean) => void
  broadcast: (msg: unknown, reliable: boolean) => void
  drop: (peerId: string) => void
  close: () => void
}

/** Odayı kurar: katılımcıların "hello" sinyaline offer ile cevap verir */
export function hostRoom(
  room: string,
  myId: string,
  h: { onPeerOpen: (peerId: string) => void; onMessage: (peerId: string, msg: unknown) => void; onPeerClose: (peerId: string) => void },
): HostNet {
  const peers = new Map<string, Peer>()
  let done = false
  const drop = (id: string) => {
    const p = peers.get(id)
    if (!p) return
    peers.delete(id)
    p.pc.close()
  }
  const ch = openChannel(room, myId, async (s) => {
    if (s.kind === 'hello') {
      // Aynı kişi yeniden "hello" derse (sayfa yenileme vb.) eski bağlantıyı at
      // Bağlantı hâlâ kuruluyorsa (mobilde birkaç saniye sürebilir) bekle
      const old = peers.get(s.from)
      if (old && (old.open || Date.now() - old.born < 10000)) return
      drop(s.from)
      const p = makePeer((cand) => send(ch, { kind: 'ice', from: myId, to: s.from, cand }))
      peers.set(s.from, p)
      wireChannels(
        p,
        () => h.onPeerOpen(s.from),
        (m) => h.onMessage(s.from, m),
        () => {
          if (peers.get(s.from) === p) peers.delete(s.from)
          if (!done) h.onPeerClose(s.from)
        },
      )
      const offer = await p.pc.createOffer()
      await p.pc.setLocalDescription(offer)
      send(ch, { kind: 'offer', from: myId, to: s.from, sdp: offer })
    } else if (s.kind === 'answer') {
      const p = peers.get(s.from)
      if (!p || p.pc.signalingState !== 'have-local-offer') return
      await p.pc.setRemoteDescription(s.sdp)
      await flushIce(p)
    } else if (s.kind === 'ice') {
      const p = peers.get(s.from)
      if (p) await applyIce(p, s.cand)
    }
  })
  return {
    send: (id, msg, reliable) => {
      const p = peers.get(id)
      if (p) sendOn(p, msg, reliable)
    },
    broadcast: (msg, reliable) => {
      const data = JSON.stringify(msg)
      for (const p of peers.values()) {
        const dc = reliable ? p.r : p.u
        if (p.open && dc.readyState === 'open') dc.send(data)
      }
    },
    drop,
    close: () => {
      done = true
      for (const id of [...peers.keys()]) drop(id)
      ch.close()
    },
  }
}

export interface ClientNet {
  send: (msg: unknown, reliable: boolean) => void
  close: () => void
}

/** Odaya katılır: kurucu bulunana kadar birkaç saniyede bir "hello" yollar */
export function joinRoom(
  room: string,
  myId: string,
  h: { onOpen: () => void; onMessage: (msg: unknown) => void; onClose: () => void },
): ClientNet {
  let peer: Peer | null = null
  let hostId: string | null = null
  let done = false
  const ch = openChannel(room, myId, async (s) => {
    if (s.kind === 'offer') {
      if (peer?.open) return
      peer?.pc.close()
      hostId = s.from
      const p = makePeer((cand) => hostId && send(ch, { kind: 'ice', from: myId, to: hostId, cand }))
      peer = p
      wireChannels(
        p,
        () => {
          window.clearInterval(timer)
          h.onOpen()
        },
        h.onMessage,
        () => {
          if (peer === p && !done) h.onClose()
        },
      )
      await p.pc.setRemoteDescription(s.sdp)
      await flushIce(p)
      const answer = await p.pc.createAnswer()
      await p.pc.setLocalDescription(answer)
      send(ch, { kind: 'answer', from: myId, to: s.from, sdp: answer })
    } else if (s.kind === 'ice' && peer && s.from === hostId) {
      await applyIce(peer, s.cand)
    }
  }, () => hello())
  function hello() {
    send(ch, { kind: 'hello', from: myId })
  }
  // Kurucu bizden sonra gelirse ya da ilk deneme kaybolursa tekrar dene
  const timer = window.setInterval(() => !peer?.open && hello(), 3000)
  return {
    send: (msg, reliable) => peer && sendOn(peer, msg, reliable),
    close: () => {
      done = true
      window.clearInterval(timer)
      peer?.pc.close()
      ch.close()
    },
  }
}
