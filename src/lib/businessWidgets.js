// The blocks someone can put on a business's home page, and what they start with.
// `only` keeps a block to a single business ('area') or the company page ('space').
// `alone` keeps it to businesses nobody else is in.
export const WIDGETS = [
  { id: 'next',       label: 'Next up',               about: 'The most urgent open tasks' },
  { id: 'week',       label: 'Next 7 days',           about: 'Day by day, and who has what' },
  { id: 'mine',       label: 'My tasks',              about: 'Open tasks that are yours' },
  { id: 'overdue',    label: 'Overdue',               about: 'Open tasks past their date' },
  { id: 'waiting',    label: 'Waiting on something',  about: 'Tasks held up by another task or person' },
  { id: 'decisions',  label: 'Decisions to make',     about: 'Tasks labelled Decision' },
  { id: 'milestones', label: 'Milestones',            about: 'The big dates ahead' },
  { id: 'projects',   label: 'Projects',              about: 'How far along each one is' },
  { id: 'people',     label: 'Who has what',          about: 'Tasks per person, and what nobody has' },
  { id: 'done',       label: 'Finished lately',       about: 'What got done in the last 14 days' },
  { id: 'dump',       label: 'Brain dump',            about: 'Jot something down to sort later' },
  { id: 'meetings',   label: 'Meetings',              about: 'The latest notes and open actions' },
  { id: 'notes',      label: 'Keep in mind',          about: 'Things to remember that are not tasks' },
  { id: 'docs',       label: 'Docs and links',        about: 'Quick way in to your files' },
  { id: 'money',      label: 'Money in and out',      about: 'Month by month chart' },
  { id: 'results',    label: 'Results, week by week', about: 'The few numbers you track', only: 'area' },
  { id: 'sheet',      label: 'Linked Google Sheet',   about: 'A summary of your tracker', only: 'area' },
  { id: 'enquiries',  label: 'Enquiries',             about: 'Your win rate and next follow-ups', only: 'area', alone: true },
  { id: 'goals',      label: 'Goals',                 about: 'Business goals from your Goals page', only: 'space' },
]

export const widgetsFor = (area, alone) => WIDGETS.filter(w => (!w.only || w.only === (area ? 'area' : 'space')) && (!w.alone || alone))

export function defaultLayout(area, { outcomes, months }, shared) {
  if (!area) return [{ id: 'dump', size: 'square' }, { id: 'people', size: 'square' }]
  const has = list => list.some(x => x.area_id === area.id)
  return [
    area.money_on_overview && { id: 'money', size: 'wide' },
    { id: shared ? 'people' : 'next', size: 'wide' },
    { id: 'projects', size: 'square' }, { id: 'notes', size: 'square' },
    has(outcomes) && { id: 'results', size: 'wide' },
    !area.money_on_overview && has(months) && { id: 'money', size: 'wide' },
  ].filter(Boolean)
}
