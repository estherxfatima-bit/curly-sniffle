// Plain bars, longest is full width. note is an extra bit in red, such as "3 overdue".
export default function Bars({ rows }) {
  const most = Math.max(1, ...rows.map(r => r.value))
  return (
    <ul className="business-bars">
      {rows.map(r => <li key={r.key}><span>{r.name}</span><div><i style={{ width: `${(r.value / most) * 100}%` }} /></div><small>{r.value}{r.note && <b>, {r.note}</b>}</small></li>)}
    </ul>
  )
}
