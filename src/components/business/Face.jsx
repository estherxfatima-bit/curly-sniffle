import { UserRound } from 'lucide-react'

// Someone's initial in a circle, always the same colour for the same person.
const TONES = ['#f7c9b6', '#bfe3d0', '#c8d6fb', '#f3d58e', '#e3c9f4']
export default function Face({ person, size = 24 }) {
  const style = { width: size, height: size, fontSize: size * 0.46 }
  if (!person) return <span className="business-face nobody" style={style} aria-hidden="true"><UserRound size={size * 0.55} /></span>
  const n = [...person.user_id].reduce((sum, c) => sum + c.charCodeAt(0), 0)
  return <span className="business-face" style={{ ...style, background: TONES[n % TONES.length] }} aria-hidden="true">{person.display_name[0].toUpperCase()}</span>
}
