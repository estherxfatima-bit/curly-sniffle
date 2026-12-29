import { useCallback, useState } from 'react'

const COLORS = ['var(--career)', 'var(--creative)', 'var(--finance)', 'var(--wellness)', 'var(--personal)']

let nextId = 0

// A small burst from the exact point you clicked — for completion moments
// (ticking off a to-do, a habit) that are too frequent for the big
// screen-wide Confetti rain reserved for hitting daily momentum. Call
// burst(x, y) from a click handler (e.g. e.clientX/e.clientY) and render
// `confettiNode` once, near the root of whatever's using it.
export default function useConfetti() {
  const [bursts, setBursts] = useState([])

  const burst = useCallback((x, y) => {
    const id = nextId++
    const pieces = Array.from({ length: 16 }, (_, i) => {
      const angle = (Math.PI * 2 * i) / 16 + (Math.random() - 0.5) * 0.5
      const distance = 36 + Math.random() * 46
      return {
        key: i,
        color: COLORS[i % COLORS.length],
        size: 5 + Math.random() * 4,
        dx: Math.cos(angle) * distance,
        dy: Math.sin(angle) * distance - 24,
        rotate: Math.random() * 360,
        delay: Math.random() * 40,
      }
    })
    setBursts(prev => [...prev, { id, x, y, pieces }])
    setTimeout(() => setBursts(prev => prev.filter(b => b.id !== id)), 850)
  }, [])

  const confettiNode = bursts.length > 0 && (
    <div aria-hidden style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 999, overflow: 'hidden' }}>
      {bursts.map(b => (
        <div key={b.id} style={{ position: 'absolute', left: b.x, top: b.y, width: 0, height: 0 }}>
          {b.pieces.map(p => (
            <span
              key={p.key}
              style={{
                position: 'absolute',
                width: p.size, height: p.size * 0.6,
                background: p.color,
                animation: `confetti-piece 0.75s ease-out ${p.delay}ms forwards`,
                '--dx': `${p.dx}px`,
                '--dy': `${p.dy + 50}px`,
                '--rot': `${p.rotate}deg`,
              }}
            />
          ))}
        </div>
      ))}
    </div>
  )

  return { burst, confettiNode }
}
