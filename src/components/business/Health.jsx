import { HEALTH, AREA_STATUS, statusOf } from '../../lib/business'

// How it's going, or for something not running yet, that it isn't.
// Until someone writes an update, nobody has said it's on track, so it just says Active.
export default function Health({ area }) {
  const status = statusOf(area), h = status !== 'active' || !area.updated_by ? AREA_STATUS[status] : HEALTH[area.health]
  return <span className="business-health"><i style={{ background: h.color }} />{h.label}</span>
}
