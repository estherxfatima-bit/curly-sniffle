import { table, write } from '../lib/learning'

// Changing, deleting and moving steps, shared by a topic and the research list.
// Each change shows at once and goes back if it doesn't save.
export function useSteps(steps, setSteps, setProblem, groupOf = () => null) {
  async function update(id, patch) {
    const before = steps.find(s => s.id === id)
    setSteps(l => l.map(s => s.id === id ? { ...s, ...patch } : s))
    try { await write(table('steps').update(patch).eq('id', id)); setProblem('') } catch (e) {
      // Typed notes stay on screen to be saved again.
      if (!('notes' in patch || 'reflection_notes' in patch)) setSteps(l => l.map(s => s.id === id ? before : s))
      setProblem(e.message)
      throw e
    }
  }
  async function remove(id) {
    try { await write(table('steps').delete().eq('id', id)); setSteps(l => l.filter(s => s.id !== id)); setProblem('') } catch (e) { setProblem(e.message) }
  }
  // Moves within its own section, never past steps you can't see beside it.
  async function move(id, by) {
    const step = steps.find(s => s.id === id)
    const near = steps.filter(s => groupOf(s) === groupOf(step))
    const other = near[near.indexOf(step) + by]
    if (!other) return
    const next = [...steps]
    next[steps.indexOf(step)] = other
    next[steps.indexOf(other)] = step
    const placed = next.map((s, i) => ({ ...s, sort_order: i }))
    const changed = placed.filter(s => steps.find(b => b.id === s.id).sort_order !== s.sort_order)
    setSteps(() => placed)
    try { await Promise.all(changed.map(s => write(table('steps').update({ sort_order: s.sort_order }).eq('id', s.id)))); setProblem('') } catch (e) { setSteps(() => steps); setProblem(e.message) }
  }
  return { update, remove, move }
}
