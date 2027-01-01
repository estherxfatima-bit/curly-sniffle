import { colourVars } from '../../lib/weekly'
import '../../ring.css'

// The percentage inside its circle.
export default function Ring({ pct, cat, size = 74, text }) {
  const w = size > 100 ? 11 : size > 60 ? 8 : 6, r = (size - w) / 2, round = 2 * Math.PI * r, part = Math.max(0, Math.min(100, pct)) / 100
  return (
    <svg className="gl-ring" style={{ ...(cat && colourVars(cat.colour)), width: size, height: size }} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={text || `${pct}%`}>
      <circle cx={size / 2} cy={size / 2} r={r} strokeWidth={w} />
      {part > 0 && <circle className="on" cx={size / 2} cy={size / 2} r={r} strokeWidth={w} strokeLinecap="round" strokeDasharray={`${round * part} ${round}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />}
      <text x="50%" y="50%" dy=".35em" textAnchor="middle" fontSize={size * (text ? 0.22 : size > 100 ? 0.27 : 0.25)}>{text || `${pct}%`}</text>
    </svg>
  )
}
