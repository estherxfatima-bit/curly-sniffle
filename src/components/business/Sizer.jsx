const SIZES = [['small', 'S', 'small'], ['square', 'M', 'medium'], ['wide', 'L', 'large']]

export default function Sizer({ label, size, onSize }) {
  return (
    <span className="business-sizer" role="group" aria-label={`Size of ${label}`}>
      {SIZES.map(([id, letter, name]) => <button key={id} type="button" aria-pressed={size === id} aria-label={`Make ${label} ${name}`} title={name[0].toUpperCase() + name.slice(1)} onClick={() => onSize(id)}>{letter}</button>)}
    </span>
  )
}
