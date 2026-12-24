import { HEALTH } from '../../lib/business'

export default function Health({ value }) {
  const h = HEALTH[value]
  return <span className="business-health"><i style={{ background: h.color }} />{h.label}</span>
}
