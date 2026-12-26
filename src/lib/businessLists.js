export const EVERYTHING = 'all'

// A business's work, split up the way you'd have separate projects: each project
// is a list, then each section's loose tasks, then anything left over. A project's own
// sections stay inside it.
export function listsIn(areaId, tasks, projects, sections) {
  const list = (key, name, theirs, add, always) => ({ key, name, tasks: theirs, open: theirs.filter(t => !t.done).length, add, always })
  const loose = tasks.filter(t => !t.project_id)
  return [
    ...projects.filter(p => p.area_id === areaId && p.status !== 'done').map(p => ({ ...list(`p-${p.id}`, p.name, tasks.filter(t => t.project_id === p.id), { project_id: p.id }, true), project: p })),
    ...sections.filter(s => s.area_id === areaId).map(s => ({ ...list(`s-${s.id}`, s.name, loose.filter(t => t.section_id === s.id), { section_id: s.id }, !s.project_id && !tasks.some(t => t.section_id === s.id)), section: s })),
    list('loose', 'Everything else', loose.filter(t => !t.section_id), {}),
  ].filter(l => l.tasks.length || l.always)
}
