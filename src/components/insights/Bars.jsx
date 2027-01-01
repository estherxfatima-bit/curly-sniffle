import { format } from 'date-fns'
import { firstOf } from '../../lib/insights'

const short = (n, money) => (money ? (n >= 1000 ? `£${(n / 1000).toFixed(1)}k` : `£${n}`) : n)

// How each month compares. The one you're looking at is filled in.
export default function Bars({ keys, values, at, money, wide, what }) {
  const top = Math.max(1, ...values.map(v => v || 0)), tall = wide ? 88 : 36
  return (
    <div className={`in-bars ${wide ? 'wide' : ''}`} role="img" aria-label={`${what}: ${keys.map((k, i) => (values[i] == null ? null : `${format(firstOf(k), 'MMMM')} ${short(values[i], money)}`)).filter(Boolean).join(', ')}`}>
      {keys.map((k, i) => <span key={k} className={k === at ? 'now' : ''}>{values[i] == null ? '' : short(values[i], money)}<i style={{ height: values[i] == null ? 0 : Math.max(3, (values[i] / top) * tall) }} />{format(firstOf(k), 'MMMMM')}</span>)}
    </div>
  )
}
