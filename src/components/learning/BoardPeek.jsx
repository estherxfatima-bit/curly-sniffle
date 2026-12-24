import { useStored } from '../../hooks/useStored'

// A small look at the topic's board. Press it to open the real thing.
export default function BoardPeek({ userId, id, onOpen }) {
  const { value } = useStored(userId, `board:${id}`)
  if (value === undefined) return null
  const heightOf = n => n.h || (n.kind === 'picture' ? n.w * 1.2 : n.kind === 'text' ? 80 : 100)
  const left = Math.min(...value.map(n => n.x)) - 20, top = Math.min(...value.map(n => n.y)) - 20
  const w = Math.max(...value.map(n => n.x + n.w)) + 20 - left, h = Math.max(...value.map(n => n.y + heightOf(n))) + 20 - top
  return (
    <button className="card learn-peek" onClick={onOpen}>
      <h3>Board</h3>
      {value.length ? (
        <svg viewBox={`${left} ${top} ${w} ${h}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">{value.map(n => n.kind === 'picture' ? <image key={n.id} href={n.url} x={n.x} y={n.y} width={n.w} height={heightOf(n)} preserveAspectRatio="xMidYMid slice" />
          : n.kind === 'ink' ? <polyline key={n.id} points={n.points.map(p => `${p[0] + n.x},${p[1] + n.y}`).join(' ')} fill="none" stroke={n.ink || 'currentColor'} strokeWidth={n.nib} strokeLinecap="round" />
            : <foreignObject key={n.id} x={n.x} y={n.y} width={n.w} height={heightOf(n)}><div className={`board-note ${n.kind} font-${n.font || 'plain'}`} style={{ background: n.kind === 'note' ? n.colour : undefined, color: n.ink || undefined, '--size': n.size || 1 }}><div className="board-text">{n.text}</div></div></foreignObject>)}</svg>
      ) : <p>An open space for messy thinking. Write, draw and stick pictures anywhere.</p>}
    </button>
  )
}
