import { useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import type { Input } from '../../lib/arena/physics'

/**
 * Telefon kontrolleri: ekranın sol yarısına dokunulan yerde sanal joystick belirir,
 * sağ alttaki düğme şut çeker. Girişler doğrudan verilen nesneye yazılır (her karede okunur).
 */
export default function TouchControls({ input }: { input: Input }) {
  const stick = useRef<{ id: number; ox: number; oy: number } | null>(null)
  const [knob, setKnob] = useState<{ ox: number; oy: number; dx: number; dy: number } | null>(null)
  const [kick, setKick] = useState(false)
  const R = 50

  const down = (e: RPointerEvent<HTMLDivElement>) => {
    if (stick.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    stick.current = { id: e.pointerId, ox: e.clientX, oy: e.clientY }
    setKnob({ ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 })
  }
  const move = (e: RPointerEvent<HTMLDivElement>) => {
    const s = stick.current
    if (!s || s.id !== e.pointerId) return
    let dx = e.clientX - s.ox
    let dy = e.clientY - s.oy
    const len = Math.hypot(dx, dy)
    if (len > R) {
      dx = (dx / len) * R
      dy = (dy / len) * R
    }
    // Küçük titremeleri yok say
    const dead = len < 8
    input.dx = dead ? 0 : dx / R
    input.dy = dead ? 0 : dy / R
    setKnob({ ox: s.ox, oy: s.oy, dx, dy })
  }
  const up = (e: RPointerEvent<HTMLDivElement>) => {
    if (stick.current?.id !== e.pointerId) return
    stick.current = null
    input.dx = 0
    input.dy = 0
    setKnob(null)
  }
  const setK = (v: boolean) => {
    input.kick = v
    setKick(v)
  }

  return (
    <div className="pointer-events-none absolute inset-0 select-none" style={{ touchAction: 'none' }}>
      <div
        className="pointer-events-auto absolute inset-y-0 left-0 w-1/2"
        style={{ touchAction: 'none' }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      />
      {knob && (
        <div className="pointer-events-none fixed" style={{ left: knob.ox - R, top: knob.oy - R, width: 2 * R, height: 2 * R }}>
          <div className="h-full w-full rounded-full border-2 border-white/40 bg-white/10" />
          <div
            className="absolute h-11 w-11 rounded-full bg-white/70"
            style={{ left: R - 22 + knob.dx, top: R - 22 + knob.dy }}
          />
        </div>
      )}
      <button
        type="button"
        className={`pointer-events-auto absolute bottom-6 right-6 grid h-20 w-20 place-items-center rounded-full border-2 border-white/60 text-sm font-extrabold text-white ${kick ? 'bg-white/50' : 'bg-white/20'}`}
        style={{ touchAction: 'none' }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          setK(true)
        }}
        onPointerUp={() => setK(false)}
        onPointerCancel={() => setK(false)}
        onContextMenu={(e) => e.preventDefault()}
      >
        ŞUT
      </button>
    </div>
  )
}
