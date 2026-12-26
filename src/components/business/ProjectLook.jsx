import { useState } from 'react'
import { BookOpen, Brush, Calendar, Camera, ChartNoAxesColumn, Clapperboard, Flag, Gift, Heart, House, KeyRound, List, Mail, MapPin, Megaphone, PoundSterling, Rocket, Settings, ShoppingBag, Sparkles, Star, Target, Truck, Users } from 'lucide-react'
import { PROJECT_COLOURS, areaStyle } from '../../lib/business'
import { colourVars } from '../../lib/weekly'

const SYMBOLS = {
  list: [List, 'List'], calendar: [Calendar, 'Calendar'], people: [Users, 'People'], star: [Star, 'Star'], flag: [Flag, 'Flag'], target: [Target, 'Target'], rocket: [Rocket, 'Rocket'], chart: [ChartNoAxesColumn, 'Chart'],
  settings: [Settings, 'Cog'], home: [House, 'Home'], key: [KeyRound, 'Key'], sparkles: [Sparkles, 'Sparkles'], brush: [Brush, 'Brush'], camera: [Camera, 'Camera'], film: [Clapperboard, 'Film'], megaphone: [Megaphone, 'Megaphone'],
  mail: [Mail, 'Letter'], pin: [MapPin, 'Place'], money: [PoundSterling, 'Money'], bag: [ShoppingBag, 'Shopping bag'], van: [Truck, 'Van'], book: [BookOpen, 'Book'], heart: [Heart, 'Heart'], gift: [Gift, 'Gift'],
}

// A project's coloured tile with its symbol. A list, until someone picks another.
export function ProjectIcon({ project, area, size = 24 }) {
  const [Icon] = SYMBOLS[project.icon] || SYMBOLS.list, own = project.color
  return <i className="project-icon" aria-hidden="true" style={{ ...(own ? colourVars(own) : { '--k': areaStyle(area).color, '--on-k': '#fffaf0' }), width: size, height: size, borderRadius: size * .28 }}><Icon size={Math.round(size * .6)} strokeWidth={2.4} /></i>
}

export function LookPicker({ value, area, onPick }) {
  const { color } = value, mixed = color && !PROJECT_COLOURS.some(([c]) => c === color)
  return (
    <div className="project-look">
      <div className="project-swatches" role="group" aria-label="Colour">
        {PROJECT_COLOURS.map(([c, name]) => <button type="button" key={c} style={{ background: c }} title={name} aria-label={name} aria-pressed={color === c} onClick={() => onPick({ color: c })} />)}
        <label title="Any colour" className={mixed ? 'on' : ''} style={mixed ? { background: color } : undefined}><span>{mixed ? '' : '+'}</span><input type="color" aria-label="Any colour" key={color} defaultValue={color || '#5c6526'} onBlur={e => { if (e.target.value !== (color || '#5c6526')) onPick({ color: e.target.value }) }} /></label>
        {color && <button type="button" className="plain" onClick={() => onPick({ color: null })}>Same as {area?.name || 'the business'}</button>}
      </div>
      <div className="project-symbols" role="group" aria-label="Symbol">
        {Object.entries(SYMBOLS).map(([id, [Icon, name]]) => <button type="button" key={id} title={name} aria-label={name} aria-pressed={(value.icon || 'list') === id} onClick={() => onPick({ icon: id })}><Icon size={19} /></button>)}
      </div>
    </div>
  )
}

// The tile beside a project's name. Tap it to change its colour and symbol.
export default function ProjectLook({ project, area, size = 30, onPick }) {
  const [open, setOpen] = useState(false)
  return <>
    <button type="button" className="project-tile" title="Change colour and symbol" aria-label={`Change the colour and symbol of ${project.name}`} aria-expanded={open} onClick={() => setOpen(!open)}><ProjectIcon project={project} area={area} size={size} /></button>
    {open && <LookPicker value={project} area={area} onPick={look => onPick(project, look)} />}
  </>
}
