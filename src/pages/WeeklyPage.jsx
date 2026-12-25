import { useState, useEffect, useRef, Fragment } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { format, startOfWeek, endOfWeek, parseISO, addWeeks, subWeeks } from 'date-fns'
import { supabase } from '../lib/supabase'
import { withNetworkRetry, friendlyErrorMessage } from '../lib/network'
import { useAuth } from '../hooks/useAuth'
import { TASK_AREAS, AREA_COLORS, priorityRank, priorityFilterOptions, PRIORITY_COLORS, DAY_LABELS, getQuarterFromDate } from '../lib/constants'
import PriorityDot from '../components/shared/PriorityDot'
import { toMinutes, minutesToTimeString, dateAndMinutesToISO } from '../lib/timeBlocking'
import { createCalendarEvent } from '../lib/googleCalendar'
import { ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Plus, Trash2, RotateCcw, Repeat, MessageSquare, Check, Target, Building2, Star, CalendarClock, Ban } from 'lucide-react'
import WeeklyReviewModal from '../components/weekly/WeeklyReviewModal'
import CarryForwardReviewModal from '../components/weekly/CarryForwardReviewModal'
import PastReviews from '../components/weekly/PastReviews'
import WeeklyQuote from '../components/dashboard/WeeklyQuote'
import TaskExpansion from '../components/weekly/TaskExpansion'
import WeeklyTaskCard from '../components/weekly/WeeklyTaskCard'
import TaskDetailPanel from '../components/weekly/TaskDetailPanel'
import GoalDetailPanel from '../components/weekly/GoalDetailPanel'
import CardView from '../components/weekly/CardView'
import KanbanView from '../components/weekly/KanbanView'
import TimelineView from '../components/weekly/TimelineView'
import WeeklyAgenda from '../components/calendar/WeeklyAgenda'
import ArcRing from '../components/ui/ArcRing'
import BusinessPicker from '../components/business/BusinessPicker'
import SendToBusiness from '../components/business/SendToBusiness'
import { useBusinessSpaces } from '../hooks/useBusinessSpaces'
import GoalTaskPicker from '../components/dashboard/GoalTaskPicker'
import BrainDump from '../components/shared/BrainDump'

const FREQUENCIES = ['Daily', 'Weekly', '2x/week', '3x/week', 'One-off']
const DAY_SHORT_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const WORK_AREA = 'Work (9–5)'

function areaColor(area) {
  return AREA_COLORS[area] || AREA_COLORS.Other
}

function goalProgress(goal, milestones) {
  if (goal.tracking_type === 'metric') {
    const target = Number(goal.metric_target ?? 0)
    const current = Number(goal.metric_current ?? 0)
    return target > 0 ? Math.round((current / target) * 100) : 0
  }
  const ms = milestones.filter(m => m.goal_id === goal.id)
  return ms.length ? Math.round((ms.filter(m => m.complete).length / ms.length) * 100) : 0
}

function WeekDecoration() {
  return (
    <svg width="110" height="70" viewBox="0 0 110 70" fill="none">
      {[0,1,2,3,4,5,6].map(i => (
        <rect key={i} x={8 + i*14} y={18} width={10} height={34} rx={3} fill="currentColor" opacity={0.08 + i * 0.04} />
      ))}
      <rect x="8" y="10" width="94" height="2" rx="1" fill="currentColor" opacity="0.2"/>
      <rect x="8" y="58" width="94" height="2" rx="1" fill="currentColor" opacity="0.2"/>
    </svg>
  )
}

export default function WeeklyPage() {
  const { user, session } = useAuth()
  const [currentWeek, setCurrentWeek] = useState(new Date())
  const [tasks, setTasks] = useState([])
  const [goals, setGoals] = useState([])
  const [milestones, setMilestones] = useState([])
  const [milestoneTasks, setMilestoneTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [showAddRow, setShowAddRow] = useState(false)
  const isBusinessMember = useBusinessSpaces().spaces.length > 0
  const [showBusinessPicker, setShowBusinessPicker] = useState(false)
  const [sendingToBusiness, setSendingToBusiness] = useState(null)
  const [showGoalPicker, setShowGoalPicker] = useState(false)
  const [showReview, setShowReview] = useState(false)
  const [showPastReviews, setShowPastReviews] = useState(false)
  const [showCarryForwardReview, setShowCarryForwardReview] = useState(false)
  const [showDismissedLog, setShowDismissedLog] = useState(false)
  const [expandedTask, setExpandedTask] = useState(null)
  const [groupBy, setGroupBy] = useState('none')
  const [priorityFilter, setPriorityFilter] = useState('') // '' | urgent | high | medium | low | none
  const [newTask, setNewTask] = useState({ area: 'Career', action: '', frequency: 'Weekly', specific_task: '', goal_id: '', recurring: false })
  const [savedQuote, setSavedQuote] = useState(null)
  const [prefs, setPrefs] = useState(null)
  const [timeBlocking, setTimeBlocking] = useState(false)
  const [viewMode, setViewModeState] = useState(() => localStorage.getItem('weeklyViewMode') || 'table')
  const [detailTask, setDetailTask] = useState(null)
  const [showGoalsPanel, setShowGoalsPanelState] = useState(() => localStorage.getItem('weeklyShowGoals') !== 'false')
  const [detailGoal, setDetailGoal] = useState(null)

  function setViewMode(v) { setViewModeState(v); localStorage.setItem('weeklyViewMode', v) }
  function setShowGoalsPanel(v) { setShowGoalsPanelState(v); localStorage.setItem('weeklyShowGoals', v) }

  const weekStart = startOfWeek(currentWeek, { weekStartsOn: 1 })
  const weekEnd   = endOfWeek(currentWeek, { weekStartsOn: 1 })
  const weekStartStr = format(weekStart, 'yyyy-MM-dd')
  const weekQuarter = getQuarterFromDate(weekStart)
  const weekYear = weekStart.getFullYear()
  const quarterGoals = goals.filter(g => g.quarter === weekQuarter && g.year === weekYear)
  const latestWeekRef = useRef(weekStartStr)

  useEffect(() => {
    latestWeekRef.current = weekStartStr
    if (user) { loadTasks(); loadGoals(); loadQuote(); loadPrefs() }
  }, [user, currentWeek])
  // A priority changed from a nudge shows here straight away.
  useEffect(() => {
    const again = () => loadTasks()
    window.addEventListener('tasks:refresh', again)
    return () => window.removeEventListener('tasks:refresh', again)
  }, [currentWeek]) // eslint-disable-line react-hooks/exhaustive-deps

  // A link to one task goes to its week and opens it.
  const [params, setParams] = useSearchParams()
  const wanted = params.get('find')
  useEffect(() => {
    if (!wanted) return
    let here = true
    supabase.from('weekly_tasks').select('*').eq('id', wanted).eq('user_id', user.id).maybeSingle().then(({ data }) => {
      if (!here || !data) return // Spotlight says so if it can't be found
      setCurrentWeek(parseISO(data.week_start))
      setDetailTask(data)
      setParams(p => { p.delete('find'); return p }, { replace: true })
    })
    return () => { here = false }
  }, [wanted, user.id, setParams])
  useEffect(() => { if (window.location.search.includes('review=1')) setShowReview(true) }, [])

  async function loadPrefs() {
    const { data } = await supabase.from('user_preferences')
      .select('working_hours_start, working_hours_end, work_days, allow_personal_overlap, overlap_days, overlap_hours')
      .eq('user_id', user.id).maybeSingle()
    setPrefs(data || {
      working_hours_start: '09:00', working_hours_end: '19:00',
      work_days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], allow_personal_overlap: false,
      overlap_days: [], overlap_hours: [],
    })
  }

  // Minimal "time-block my day": walk 30-min slots from 6am-10pm, skip slots that
  // fall within configured work hours/work days unless the task's area is Work,
  // or personal-overlap is allowed for that day/hour. Assigns scheduled_time to
  // today's incomplete, unscheduled tasks (day_of_week matching today or unset),
  // and creates a matching event on the user's Google Calendar for each slot so
  // the time-blocked plan actually shows up there (not just in the app).
  async function timeBlockMyDay() {
    if (!prefs) return
    setTimeBlocking(true)
    try {
      const now = new Date()
      const todayIdx = (now.getDay() + 6) % 7 // 0=Mon..6=Sun
      const todayLabel = DAY_LABELS[todayIdx]
      const todayStr = format(now, 'yyyy-MM-dd')

      const candidates = tasks
        .filter(t => !t.complete && !t.scheduled_time && (t.day_of_week == null || t.day_of_week === todayIdx))
        .sort(byPriority)

      if (!candidates.length) { setTimeBlocking(false); return }

      const workStart = toMinutes(prefs.working_hours_start, 9 * 60)
      const workEnd = toMinutes(prefs.working_hours_end, 19 * 60)
      const isWorkDay = (prefs.work_days || []).includes(todayLabel)
      const overlapAllowedToday = prefs.allow_personal_overlap && (prefs.overlap_days || []).includes(todayLabel)
      const overlapRanges = (prefs.overlap_hours || []).map(r => ({ start: toMinutes(r.start, 0), end: toMinutes(r.end, 0) }))

      function slotIsWorkBlocked(slotStart, slotEnd, area) {
        if (area === WORK_AREA) return false
        if (!isWorkDay) return false
        const withinWorkHours = slotStart < workEnd && slotEnd > workStart
        if (!withinWorkHours) return false
        if (prefs.allow_personal_overlap && overlapAllowedToday) {
          const withinOverlapRange = overlapRanges.some(r => slotStart >= r.start && slotEnd <= r.end)
          if (withinOverlapRange) return false
        }
        return true
      }

      const SLOT = 30
      const DAY_START = 6 * 60
      const DAY_END = 22 * 60
      const taken = new Set(
        tasks.filter(t => t.scheduled_time).map(t => toMinutes(t.scheduled_time, 0))
      )

      const updates = []
      for (const task of candidates) {
        let placed = false
        for (let slot = DAY_START; slot + SLOT <= DAY_END; slot += SLOT) {
          if (taken.has(slot)) continue
          if (slotIsWorkBlocked(slot, slot + SLOT, task.area)) continue
          taken.add(slot)
          updates.push({ id: task.id, scheduled_time: minutesToTimeString(slot) })
          placed = true
          break
        }
        if (!placed) continue
      }

      // Create a matching Google Calendar event for each slot (best-effort —
      // a failure here shouldn't stop the local schedule from being saved).
      if (session?.access_token) {
        for (const u of updates) {
          const task = candidates.find(t => t.id === u.id)
          const startMin = toMinutes(u.scheduled_time, 0)
          const result = await createCalendarEvent(session, {
            summary: task?.specific_task || task?.action || 'Time-blocked task',
            description: 'Auto-scheduled by Life OS — Time-block my day',
            start: dateAndMinutesToISO(todayStr, startMin),
            end: dateAndMinutesToISO(todayStr, startMin + SLOT),
          })
          if (result?.id) {
            u.google_event_id = result.id
          } else {
            console.error('[WeeklyPage] timeBlockMyDay: failed to create Google Calendar event', result?.error, { task, slot: u })
          }
        }
      } else {
        console.error('[WeeklyPage] timeBlockMyDay: no Google session — skipping calendar event creation', updates)
      }

      for (const u of updates) {
        await supabase.from('weekly_tasks')
          .update({ scheduled_time: u.scheduled_time, ...(u.google_event_id ? { google_event_id: u.google_event_id } : {}) })
          .eq('id', u.id)
      }
      setTasks(prev => prev.map(t => {
        const u = updates.find(x => x.id === t.id)
        return u ? { ...t, scheduled_time: u.scheduled_time, ...(u.google_event_id ? { google_event_id: u.google_event_id } : {}) } : t
      }))

      // Let the app's calendar view (and anything else listening) know new
      // events may exist so it can refresh without a manual page reload.
      window.dispatchEvent(new CustomEvent('calendar:refresh'))
    } finally {
      setTimeBlocking(false)
    }
  }

  async function loadQuote() {
    const { data } = await supabase.from('weekly_quotes').select('quote').eq('user_id', user.id).eq('week_start', weekStartStr).maybeSingle()
    setSavedQuote(data?.quote || null)
  }

  async function loadTasks() {
    const snap = weekStartStr
    setLoading(true)
    const { data } = await supabase.from('weekly_tasks').select('*')
      .eq('user_id', user.id).eq('week_start', snap).eq('archived', false).order('created_at')
    // Discard if the user navigated to a different week while this was in flight
    if (latestWeekRef.current !== snap) return
    const loaded = data || []
    setTasks(loaded)
    setLoading(false)
    await ensureRecurringTasks(loaded)
  }

  // If viewing the current week, auto-create instances of last week's recurring tasks (once).
  async function ensureRecurringTasks(currentTasks) {
    const thisWeekStart = format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd')
    if (weekStartStr !== thisWeekStart) return

    const prevWeekStart = format(subWeeks(weekStart, 1), 'yyyy-MM-dd')
    const { data: prevRecurring } = await supabase.from('weekly_tasks').select('*')
      .eq('user_id', user.id).eq('week_start', prevWeekStart).eq('recurring', true)
    if (!prevRecurring?.length) return

    const toCreate = prevRecurring.filter(pt =>
      !currentTasks.some(t => t.recurring && t.area === pt.area && t.specific_task === pt.specific_task)
    )
    if (!toCreate.length) return

    const { data: created } = await supabase.from('weekly_tasks').insert(
      toCreate.map(t => ({
        user_id: user.id, week_start: weekStartStr, area: t.area, action: t.action,
        frequency: t.frequency, specific_task: t.specific_task, goal_id: t.goal_id,
        complete: false, carried_forward: false, recurring: true, day_of_week: t.day_of_week,
      }))
    ).select()
    if (created?.length) setTasks(prev => [...prev, ...created])
  }

  async function loadGoals() {
    const { data: goalsData } = await supabase.from('goals').select('*').eq('user_id', user.id)
    setGoals(goalsData || [])
    const { data: milestonesData } = await supabase.from('milestones').select('*').eq('user_id', user.id).order('sort_order')
    setMilestones(milestonesData || [])
    const { data: milestoneTasksData } = await supabase.from('milestone_tasks').select('*').eq('user_id', user.id).order('sort_order')
    setMilestoneTasks(milestoneTasksData || [])
  }

  async function addTask() {
    if (!newTask.specific_task.trim()) return
    const { data, error } = await withNetworkRetry(() => supabase.from('weekly_tasks').insert({
      user_id: user.id, week_start: weekStartStr, ...newTask,
      goal_id: newTask.goal_id || null, complete: false, carried_forward: false,
    }).select().single())
    if (error) { alert(`Couldn't save task: ${friendlyErrorMessage(error)}`); return }
    setTasks(prev => [...prev, data])
    setNewTask({ area: 'Career', action: '', frequency: 'Weekly', specific_task: '', goal_id: '', recurring: false })
    setShowAddRow(false)
  }

  async function pullFromGoalTask(goal, task, milestoneId) {
    const area = goal.category === 'Wellness' ? 'Health/Wellness' : goal.category
    const { data, error } = await withNetworkRetry(() => supabase.from('weekly_tasks').insert({
      user_id: user.id, week_start: weekStartStr,
      area, action: goal.primary_goal?.slice(0, 60) || '', frequency: 'One-off',
      specific_task: task.text, goal_id: goal.id, milestone_id: milestoneId || null,
      complete: false, carried_forward: false,
    }).select().single())
    if (error) { alert(`Couldn't pull task: ${friendlyErrorMessage(error)}`); return }
    setTasks(prev => [...prev, data])
    setShowGoalPicker(false)
  }

  async function toggleTask(task) {
    const newVal = !task.complete
    await supabase.from('weekly_tasks').update({ complete: newVal }).eq('id', task.id)
    setTasks(prev => prev.map(t => t.id === task.id ? { ...t, complete: newVal } : t))
    // Auto-expand so the notes field is immediately visible inline
    setExpandedTask(prev => prev === task.id ? prev : task.id)
  }

  async function deleteTask(id) {
    await supabase.from('weekly_tasks').delete().eq('id', id)
    setTasks(prev => prev.filter(t => t.id !== id))
  }

  async function pushToNextWeek(task) {
    const nextWeekStart = format(addWeeks(weekStart, 1), 'yyyy-MM-dd')
    await supabase.from('weekly_tasks').insert({
      user_id: user.id, week_start: nextWeekStart, area: task.area, action: task.action,
      frequency: task.frequency, specific_task: task.specific_task, goal_id: task.goal_id,
      complete: false, carried_forward: true, notes: '', prev_notes: task.notes || null, subtasks: task.subtasks, time_allocation: task.time_allocation,
      is_private: task.is_private ?? false, business_item_id: task.business_item_id, partner_assignment_id: task.partner_assignment_id, priority_level: task.priority_level,
    })
    await supabase.from('weekly_tasks').update({ archived: true }).eq('id', task.id)
    setTasks(prev => prev.filter(t => t.id !== task.id))
    if (expandedTask === task.id) setExpandedTask(null)
  }

  function carryForwardIncomplete() {
    const incomplete = tasks.filter(t => !t.complete)
    if (!incomplete.length) return
    setShowCarryForwardReview(true)
  }

  async function confirmCarryForward(tasksToKeep) {
    setShowCarryForwardReview(false)
    if (!tasksToKeep.length) return
    const nextWeekStart = format(addWeeks(weekStart, 1), 'yyyy-MM-dd')
    await supabase.from('weekly_tasks').insert(
      tasksToKeep.map(t => ({ user_id: user.id, week_start: nextWeekStart, area: t.area, action: t.action, frequency: t.frequency, specific_task: t.specific_task, goal_id: t.goal_id, complete: false, carried_forward: true, notes: '', prev_notes: t.notes || null, subtasks: t.subtasks, time_allocation: t.time_allocation, is_private: t.is_private ?? false, business_item_id: t.business_item_id, partner_assignment_id: t.partner_assignment_id, priority_level: t.priority_level }))
    )
  }

  function togglePriority(task) {
    updateTaskField(task.id, 'priority', !task.priority)
  }

  async function updateTaskField(taskId, field, value) {
    await supabase.from('weekly_tasks').update({ [field]: value }).eq('id', taskId)
    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, [field]: value } : t))
  }

  async function dismissTask(taskId, reason) {
    await supabase.from('weekly_tasks').update({ dismissed: true, dismissed_reason: reason || null }).eq('id', taskId)
    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, dismissed: true, dismissed_reason: reason || null } : t))
  }

  async function undismissTask(taskId) {
    await supabase.from('weekly_tasks').update({ dismissed: false, dismissed_reason: null }).eq('id', taskId)
    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, dismissed: false, dismissed_reason: null } : t))
  }

  async function toggleSubtask(task, subId) {
    const subs = (task.subtasks || []).map(s => s.id === subId ? { ...s, complete: !s.complete } : s)
    await supabase.from('weekly_tasks').update({ subtasks: subs }).eq('id', task.id)
    setTasks(prev => prev.map(t => t.id === task.id ? { ...t, subtasks: subs } : t))
  }

  async function addSubtask(task, text) {
    const subs = [...(task.subtasks || []), { id: crypto.randomUUID(), text, complete: false }]
    await supabase.from('weekly_tasks').update({ subtasks: subs }).eq('id', task.id)
    setTasks(prev => prev.map(t => t.id === task.id ? { ...t, subtasks: subs } : t))
  }

  async function editSubtaskText(task, subId, text) {
    const subs = (task.subtasks || []).map(s => s.id === subId ? { ...s, text } : s)
    await supabase.from('weekly_tasks').update({ subtasks: subs }).eq('id', task.id)
    setTasks(prev => prev.map(t => t.id === task.id ? { ...t, subtasks: subs } : t))
  }

  async function removeSubtask(task, subId) {
    const subs = (task.subtasks || []).filter(s => s.id !== subId)
    await supabase.from('weekly_tasks').update({ subtasks: subs }).eq('id', task.id)
    setTasks(prev => prev.map(t => t.id === task.id ? { ...t, subtasks: subs } : t))
  }

  async function reorderSubtasks(task, subs) {
    await supabase.from('weekly_tasks').update({ subtasks: subs }).eq('id', task.id)
    setTasks(prev => prev.map(t => t.id === task.id ? { ...t, subtasks: subs } : t))
  }

  const incompleteCount = tasks.filter(t => !t.complete).length
  const doneCount = tasks.filter(t => t.complete).length

  // Show a nudge Thu/Fri of the current week when any task is missing a note
  const todayDow = new Date().getDay() // 0=Sun,6=Sat
  const isCurrentWeek = weekStartStr === format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd')
  const showMissingNotesNudge = isCurrentWeek && (todayDow === 6 || todayDow === 0) && tasks.some(t => !t.notes?.trim())
  const missingNotesCount = tasks.filter(t => !t.notes?.trim()).length
  const carriedThisWeek = tasks.filter(t => t.carried_forward && !t.complete).length

  const dismissedTasks = tasks.filter(t => t.dismissed)

  const visibleTasks = tasks.filter(t => !t.dismissed).filter(t => {
    if (priorityFilter === 'none') return !t.priority_level
    if (priorityFilter) return t.priority_level === priorityFilter
    return true
  })

  // High-priority tasks float to the top within each group.
  const byPriority = (a, b) => priorityRank(a.priority_level) - priorityRank(b.priority_level)

  // Build groups based on the grouping toggle
  let groups = []
  if (groupBy === 'none') {
    groups = [{ key: 'all', label: null, tasks: visibleTasks.sort(byPriority) }]
  } else if (groupBy === 'area') {
    groups = TASK_AREAS.map(area => ({
      key: area, label: area, color: areaColor(area), tasks: visibleTasks.filter(t => t.area === area).sort(byPriority),
    })).filter(g => g.tasks.length)
  } else {
    groups = quarterGoals.map(g => ({
      key: g.id, label: g.primary_goal, goal: g, pct: goalProgress(g, milestones), tasks: visibleTasks.filter(t => t.goal_id === g.id).sort(byPriority),
    }))
    const ungrouped = visibleTasks.filter(t => !t.goal_id).sort(byPriority)
    if (ungrouped.length) groups.push({ key: 'ungrouped', label: 'Ungrouped', tasks: ungrouped })
  }

  return (
    <div>
      <div className="card mb-5">
        <WeeklyQuote userId={user.id} weekStart={weekStartStr} savedQuote={savedQuote} onSave={setSavedQuote} />
      </div>

      {/* Missing-notes nudge — shown Thu/Fri of current week */}
      {showMissingNotesNudge && (
        <div style={{
          background: 'linear-gradient(135deg, var(--career-tint) 0%, var(--bg) 100%)',
          border: '1px solid var(--career)',
          borderRadius: 'var(--radius-lg)',
          padding: '14px 20px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
          marginBottom: 20,
        }}>
          <div>
            <p style={{ color: 'var(--career)', fontWeight: 600, fontSize: 14 }}>
              Week ending soon — {missingNotesCount} task{missingNotesCount !== 1 ? 's' : ''} missing notes
            </p>
            <p style={{ color: 'var(--text-3)', fontSize: 12, marginTop: 3 }}>
              Tap any task below to expand and add what happened — partners and Claude use this context.
            </p>
          </div>
        </div>
      )}

      {/* Carried-forward nudge */}
      {isCurrentWeek && carriedThisWeek > 0 && (
        <div style={{
          background: 'var(--bg-2)', border: '1px solid var(--warning)',
          borderRadius: 'var(--radius-lg)', padding: '12px 18px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
          marginBottom: 16,
        }}>
          <p style={{ fontSize: 13, color: 'var(--text-2)' }}>
            <span style={{ color: 'var(--warning)', fontWeight: 600 }}>{carriedThisWeek} task{carriedThisWeek !== 1 ? 's' : ''}</span> carried from last week — still incomplete.
          </p>
          <button className="btn btn-xs btn-ghost" style={{ flexShrink: 0 }} onClick={carryForwardIncomplete}>
            Review now
          </button>
        </div>
      )}

      {/* Header */}
      <div className="page-header header-career mb-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1>Weekly Plan</h1>
            <p>{format(weekStart, 'MMM d')} – {format(weekEnd, 'MMM d, yyyy')}</p>
            <div className="flex items-center gap-3 mt-3">
              <span className="badge badge-career">{doneCount} done</span>
              {incompleteCount > 0 && <span className="badge badge-warning">{incompleteCount} remaining</span>}
            </div>
          </div>
          <div className="flex items-center gap-2" style={{ flexShrink: 0 }}>
            <button className="btn btn-ghost btn-sm" onClick={() => setShowPastReviews(true)}>Past reviews</button>
            <button className="btn btn-career btn-sm" style={{ color: '#fff' }} onClick={() => setShowReview(true)}>Weekly review</button>
          </div>
        </div>
        <div className="page-header-decoration" style={{ color: 'var(--career)' }}><WeekDecoration /></div>
      </div>

      {/* Week nav */}
      <div className="flex items-center gap-3 mb-5 wrap">
        <button className="btn btn-icon" onClick={() => setCurrentWeek(w => subWeeks(w, 1))}><ChevronLeft size={16} /></button>
        <button className="btn btn-ghost btn-sm" onClick={() => setCurrentWeek(new Date())} style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>This week</button>
        <button className="btn btn-icon" onClick={() => setCurrentWeek(w => addWeeks(w, 1))}><ChevronRight size={16} /></button>

        {/* Grouping toggle */}
        <div className="flex items-center gap-1" style={{ marginLeft: 8 }}>
          <button className={`btn btn-xs ${groupBy === 'none' ? 'btn-career' : 'btn-ghost'}`} style={groupBy === 'none' ? { color: '#fff' } : {}} onClick={() => setGroupBy('none')}>All tasks</button>
          <button className={`btn btn-xs ${groupBy === 'area' ? 'btn-career' : 'btn-ghost'}`} style={groupBy === 'area' ? { color: '#fff' } : {}} onClick={() => setGroupBy('area')}>Group by Area</button>
          <button className={`btn btn-xs ${groupBy === 'goal' ? 'btn-career' : 'btn-ghost'}`} style={groupBy === 'goal' ? { color: '#fff' } : {}} onClick={() => setGroupBy('goal')}>Group by Goal</button>
        </div>

        <div style={{ flex: 1 }} />
        {incompleteCount > 0 && (
          <button className="btn btn-ghost btn-sm" onClick={carryForwardIncomplete}>
            <RotateCcw size={13} /> Carry forward ({incompleteCount})
          </button>
        )}
        <button className="btn btn-ghost btn-sm" onClick={() => setShowGoalPicker(true)}>
          <Target size={13} /> Pull from goal
        </button>
        {isBusinessMember && (
          <button className="btn btn-ghost btn-sm" onClick={() => setShowBusinessPicker(true)}>
            <Building2 size={13} /> Pull from business
          </button>
        )}
        <button className="btn btn-ghost btn-sm" onClick={timeBlockMyDay} disabled={timeBlocking || !prefs}>
          <CalendarClock size={13} /> {timeBlocking ? 'Time-blocking…' : 'Time-block my day'}
        </button>
        <button className="btn btn-career btn-sm" style={{ color: '#fff' }} onClick={() => setShowAddRow(v => !v)}>
          <Plus size={14} /> Add task
        </button>
      </div>

      {/* Quarterly goals panel */}
      {quarterGoals.length > 0 && (
        <div style={{ marginBottom: 16, border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
          <button
            onClick={() => setShowGoalsPanel(!showGoalsPanel)}
            style={{
              display: 'flex', alignItems: 'center', gap: 8, width: '100%',
              padding: '9px 14px', background: 'var(--bg-2)', border: 'none', cursor: 'pointer',
              color: 'var(--text-2)',
            }}
          >
            <Target size={13} color="var(--career)" />
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--career)', flex: 1, textAlign: 'left' }}>
              Q{weekQuarter} goals — {quarterGoals.length} this quarter
            </span>
            {showGoalsPanel ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
          {showGoalsPanel && (
            <div style={{ padding: '10px 14px 12px', display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {quarterGoals.map(g => {
                const taskCount = visibleTasks.filter(t => t.goal_id === g.id).length
                const pct = goalProgress(g, milestones)
                const color = AREA_COLORS[g.category === 'Wellness' ? 'Health/Wellness' : g.category] || AREA_COLORS.Other
                return (
                  <div key={g.id} onClick={() => setDetailGoal(g)} style={{
                    display: 'flex', alignItems: 'center', gap: 8,
                    padding: '6px 12px', borderRadius: 20,
                    background: color + '12',
                    border: `1px solid ${color}30`,
                    fontSize: 12,
                    cursor: 'pointer',
                    transition: 'background 0.15s',
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = color + '22'}
                  onMouseLeave={e => e.currentTarget.style.background = color + '12'}
                  >
                    <span style={{
                      width: 8, height: 8, borderRadius: '50%',
                      background: color, flexShrink: 0,
                      opacity: pct === 100 ? 1 : 0.6,
                    }} />
                    <span style={{ color: 'var(--text)', fontWeight: 500, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {g.primary_goal}
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: color, fontWeight: 600 }}>{pct}%</span>
                    {taskCount > 0 && (
                      <span style={{ fontSize: 10, color: 'var(--text-3)', background: 'var(--bg-3)', borderRadius: 10, padding: '1px 6px' }}>
                        {taskCount} task{taskCount !== 1 ? 's' : ''} this week
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* View switcher */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 20 }}>
        {[
          ['table', 'Table', 'M3 4h18M3 9h18M3 14h18M3 19h18'],
          ['cards', 'Cards', 'M4 5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5zm10 0a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1V5zM4 15a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-4zm10 0a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-4z'],
          ['kanban', 'Kanban', 'M3 3h5v18H3zM9.5 3h5v12h-5zM16 3h5v8h-5z'],
          ['timeline', 'Timeline', 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2z'],
        ].map(([v, label, icon]) => {
          const active = viewMode === v
          return (
            <button
              key={v}
              onClick={() => setViewMode(v)}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '7px 14px',
                fontSize: 13,
                fontWeight: 500,
                background: active ? 'var(--career)' : 'var(--bg-2)',
                border: `1px solid ${active ? 'var(--career)' : 'var(--border)'}`,
                borderRadius: 20,
                color: active ? '#fff' : 'var(--text-2)',
                cursor: 'pointer',
                transition: 'all 0.15s',
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d={icon} />
              </svg>
              {label}
            </button>
          )
        })}
      </div>

      {/* Priority filter bar */}
      <div className="flex items-center gap-2 mb-5" style={{ overflowX: 'auto', flexWrap: 'nowrap' }}>
        {priorityFilterOptions().map(opt => (
          <button key={opt.value || 'all'} onClick={() => setPriorityFilter(priorityFilter === opt.value ? '' : opt.value)}
            className={`btn btn-xs ${priorityFilter === opt.value ? '' : 'btn-ghost'}`}
            style={{
              flexShrink: 0,
              ...(priorityFilter === opt.value
                ? { background: PRIORITY_COLORS[opt.value] || 'var(--career)', color: '#fff', border: 'none' }
                : {}),
            }}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Cards view */}
      {viewMode === 'cards' && (
        <div className="mb-4">
          {loading ? (
            <p style={{ textAlign: 'center', padding: 40, color: 'var(--text-3)' }}>Loading…</p>
          ) : (
            <CardView
              tasks={visibleTasks}
              goals={goals}
              onToggle={toggleTask}
              onOpenDetail={setDetailTask}
            />
          )}
        </div>
      )}

      {/* Kanban view */}
      {viewMode === 'kanban' && (
        <div className="mb-4">
          {loading ? (
            <p style={{ textAlign: 'center', padding: 40, color: 'var(--text-3)' }}>Loading…</p>
          ) : (
            <KanbanView
              tasks={visibleTasks}
              onOpenDetail={setDetailTask}
              onUpdateField={updateTaskField}
            />
          )}
        </div>
      )}

      {/* Timeline view */}
      {viewMode === 'timeline' && (
        <div className="card mb-4" style={{ padding: '12px 8px' }}>
          {loading ? (
            <p style={{ textAlign: 'center', padding: 40, color: 'var(--text-3)' }}>Loading…</p>
          ) : (
            <TimelineView
              tasks={visibleTasks}
              weekStart={weekStart}
              onOpenDetail={setDetailTask}
            />
          )}
        </div>
      )}

      {/* Table — desktop/tablet */}
      <div className="card weekly-table-view" style={{ padding: 0, overflow: 'hidden', display: viewMode === 'table' ? undefined : 'none' }}>
        <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ width: 32 }}></th>
              <th>Area</th>
              <th>Action</th>
              <th>Frequency</th>
              <th>Specific Task</th>
              <th>Goal</th>
              <th style={{ width: 90 }}>Status</th>
              <th style={{ width: 56 }}></th>
            </tr>
          </thead>
          <tbody>
            {showAddRow && (
              <tr style={{ background: 'var(--career-tint)' }}>
                <td />
                <td><select value={newTask.area} onChange={e => setNewTask(p => ({ ...p, area: e.target.value }))} style={{ fontSize: 12, padding: '4px 8px' }}>{TASK_AREAS.map(a => <option key={a}>{a}</option>)}</select></td>
                <td><input value={newTask.action} onChange={e => setNewTask(p => ({ ...p, action: e.target.value }))} placeholder="Area of action" style={{ fontSize: 12, padding: '4px 8px' }} /></td>
                <td><select value={newTask.frequency} onChange={e => setNewTask(p => ({ ...p, frequency: e.target.value }))} style={{ fontSize: 12, padding: '4px 8px' }}>{FREQUENCIES.map(f => <option key={f}>{f}</option>)}</select></td>
                <td><input value={newTask.specific_task} onChange={e => setNewTask(p => ({ ...p, specific_task: e.target.value }))} placeholder="Specific task" style={{ fontSize: 12, padding: '4px 8px' }} onKeyDown={e => e.key === 'Enter' && addTask()} /></td>
                <td>
                  <select value={newTask.goal_id} onChange={e => setNewTask(p => ({ ...p, goal_id: e.target.value }))} style={{ fontSize: 12, padding: '4px 8px' }}>
                    <option value="">No goal</option>
                    {quarterGoals.map(g => <option key={g.id} value={g.id}>{g.category}: {g.primary_goal?.slice(0, 28)}</option>)}
                  </select>
                </td>
                <td>
                  <button
                    className="btn-icon btn"
                    onClick={() => setNewTask(p => ({ ...p, recurring: !p.recurring }))}
                    title={newTask.recurring ? 'Recurring weekly — click to make one-off' : 'Make this task recur every week'}
                    style={{ color: newTask.recurring ? 'var(--career)' : undefined }}
                  >
                    <Repeat size={13} />
                  </button>
                </td>
                <td><div className="flex gap-1"><button className="btn btn-career btn-sm" style={{ color: '#fff' }} onClick={addTask}>Add</button><button className="btn btn-ghost btn-sm" onClick={() => setShowAddRow(false)}>✕</button></div></td>
              </tr>
            )}
            {loading ? (
              <tr><td colSpan={8} style={{ textAlign: 'center', padding: 32, color: 'var(--text-3)' }}>Loading…</td></tr>
            ) : tasks.length === 0 && !showAddRow ? (
              <tr><td colSpan={8} style={{ textAlign: 'center', padding: 40, color: 'var(--text-3)', fontStyle: 'italic' }}>No tasks this week — click "Add task" to start</td></tr>
            ) : (
              groups.map(group => {
                const isWorkGroup = groupBy === 'area' && group.key === WORK_AREA
                return (
                <Fragment key={group.key}>
                  {group.label !== null && (
                  <tr style={isWorkGroup ? { background: 'rgba(100,116,139,0.08)', boxShadow: 'inset 3px 0 0 0 #64748b' } : { background: 'var(--bg-2)' }}>
                    <td colSpan={8} style={{ padding: '8px 16px' }}>
                      {groupBy === 'area' ? (
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 600, color: group.color, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                          {group.label}
                        </span>
                      ) : (
                        <div className="flex items-center gap-3">
                          {group.goal && <ArcRing value={group.pct} max={100} size={28} strokeWidth={3} color="var(--career)" label={`${group.pct}%`} fontSize={8} />}
                          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>{group.label}</span>
                        </div>
                      )}
                    </td>
                  </tr>
                  )}
                  {group.tasks.length === 0 && groupBy === 'goal' && (
                    <tr>
                      <td colSpan={8} style={{ padding: '8px 16px 10px', color: 'var(--text-3)', fontSize: 12, fontStyle: 'italic' }}>
                        No tasks this week
                        {group.goal && (
                          <button className="btn btn-xs btn-ghost" style={{ marginLeft: 10 }} onClick={() => { setNewTask(p => ({ ...p, goal_id: group.key, area: group.goal.category === 'Wellness' ? 'Health/Wellness' : group.goal.category })); setShowAddRow(true) }}>
                            + Add task
                          </button>
                        )}
                      </td>
                    </tr>
                  )}
                  {group.tasks.map(task => {
                    const expanded = expandedTask === task.id
                    return (
                      <Fragment key={task.id}>
                        <tr
                          onClick={() => setExpandedTask(expanded ? null : task.id)}
                          style={{
                            opacity: task.complete ? 0.55 : 1, transition: 'opacity 0.2s', cursor: 'pointer',
                            borderLeft: `3px solid ${task.priority_level === 'urgent' ? PRIORITY_COLORS.urgent : areaColor(task.area)}`,
                            ...(isWorkGroup ? { background: 'rgba(100,116,139,0.08)' } : {}),
                          }}
                        >
                          <td>
                            <div className={`toggle-dot ${task.complete ? 'done' : ''}`} onClick={e => { e.stopPropagation(); toggleTask(task) }} style={{ margin: '0 auto' }}>
                              {task.complete && <Check size={11} color="white" strokeWidth={3} />}
                            </div>
                          </td>
                          <td><span className="badge" style={{ background: `${areaColor(task.area)}22`, color: areaColor(task.area) }}>{task.area}</span></td>
                          <td style={{ color: 'var(--text-2)', fontSize: 12 }}>{task.action}</td>
                          <td><span className="mono">{task.frequency}</span></td>
                          <td>
                            <div className="flex items-center gap-1">
                              <ChevronDown size={12} color="var(--text-3)" style={{ flexShrink: 0, transform: expanded ? 'none' : 'rotate(-90deg)', transition: 'transform 0.15s' }} />
                              {task.priority && <Star size={12} color="var(--warning)" fill="var(--warning)" style={{ flexShrink: 0 }} />}
                              <span style={{ textDecoration: task.complete ? 'line-through' : 'none', fontSize: 13 }}>{task.specific_task}</span>
                              {task.recurring && <Repeat size={11} color="var(--career)" style={{ flexShrink: 0 }} title="Recurring every week" />}
                              {task.carried_forward && <span className="badge badge-warning" style={{ marginLeft: 6, fontSize: 9 }}>carried</span>}
                              {task.day_of_week != null && <span className="badge" style={{ marginLeft: 6, fontSize: 9, background: 'var(--career-tint)', color: 'var(--career)' }}>{DAY_SHORT_LABELS[task.day_of_week]}</span>}
                              {task.business_item_id && <Building2 size={11} color="var(--business)" style={{ flexShrink: 0 }} aria-label="Linked to business" />}
                              {task.notes && <MessageSquare size={11} color="var(--creative)" style={{ flexShrink: 0 }} />}
                            </div>
                          </td>
                          <td style={{ fontSize: 12, color: 'var(--text-3)' }}>{goals.find(g => g.id === task.goal_id)?.primary_goal?.slice(0, 24) || '—'}</td>
                          <td>{task.complete ? <span className="badge badge-success">Done</span> : <span className="badge badge-muted">Open</span>}</td>
                          <td>
                            <div className="flex items-center gap-1">
                              <PriorityDot priority={task.priority_level} onChange={v => updateTaskField(task.id, 'priority_level', v)} />
                              <button
                                className="btn-icon btn"
                                onClick={e => { e.stopPropagation(); togglePriority(task) }}
                                title={task.priority ? 'Remove from this week\'s priorities' : 'Mark as a priority for this week'}
                                style={{ color: task.priority ? 'var(--warning)' : undefined }}
                              >
                                <Star size={13} fill={task.priority ? 'var(--warning)' : 'none'} />
                              </button>
                              <button className="btn-icon btn" onClick={e => { e.stopPropagation(); deleteTask(task.id) }}><Trash2 size={13} /></button>
                            </div>
                          </td>
                        </tr>
                        {expanded && (
                          <tr style={{ background: 'var(--bg-2)' }}>
                            <td colSpan={8} style={{ padding: '8px 20px 14px' }}>
                              <TaskExpansion
                                task={task}
                                goals={goals}
                                onUpdateField={(field, value) => updateTaskField(task.id, field, value)}
                                onDismiss={reason => dismissTask(task.id, reason)}
                                onToggleSubtask={subId => toggleSubtask(task, subId)}
                                onAddSubtask={text => addSubtask(task, text)}
                                onEditSubtask={(subId, text) => editSubtaskText(task, subId, text)}
                                onRemoveSubtask={subId => removeSubtask(task, subId)}
                                onReorderSubtasks={subs => reorderSubtasks(task, subs)}
                                onPushNextWeek={pushToNextWeek}
                                onSendToBusiness={isBusinessMember ? setSendingToBusiness : null}
                              />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
                </Fragment>
              )})
            )}
          </tbody>
        </table>
        </div>
      </div>

      {/* Cards — mobile (shown for table view on small screens) */}
      <div className="weekly-card-view" style={{ display: viewMode === 'table' ? undefined : 'none' }}>
        {showAddRow && (
          <div className="card-sm" style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)', background: 'var(--career-tint)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="flex gap-2 wrap">
              <select value={newTask.area} onChange={e => setNewTask(p => ({ ...p, area: e.target.value }))} style={{ fontSize: 12, padding: '4px 8px', flex: 1 }}>
                {TASK_AREAS.map(a => <option key={a}>{a}</option>)}
              </select>
              <select value={newTask.frequency} onChange={e => setNewTask(p => ({ ...p, frequency: e.target.value }))} style={{ fontSize: 12, padding: '4px 8px', flex: 1 }}>
                {FREQUENCIES.map(f => <option key={f}>{f}</option>)}
              </select>
            </div>
            <input value={newTask.action} onChange={e => setNewTask(p => ({ ...p, action: e.target.value }))} placeholder="Area of action" style={{ fontSize: 12, padding: '6px 8px' }} />
            <input value={newTask.specific_task} onChange={e => setNewTask(p => ({ ...p, specific_task: e.target.value }))} placeholder="Specific task" style={{ fontSize: 12, padding: '6px 8px' }} onKeyDown={e => e.key === 'Enter' && addTask()} />
            <select value={newTask.goal_id} onChange={e => setNewTask(p => ({ ...p, goal_id: e.target.value }))} style={{ fontSize: 12, padding: '6px 8px' }}>
              <option value="">No goal</option>
              {goals.map(g => <option key={g.id} value={g.id}>{g.category}: {g.primary_goal?.slice(0, 28)}</option>)}
            </select>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => setNewTask(p => ({ ...p, recurring: !p.recurring }))}
              style={{ alignSelf: 'flex-start', color: newTask.recurring ? 'var(--career)' : undefined }}
            >
              <Repeat size={13} /> {newTask.recurring ? 'Repeats every week' : 'Make recurring'}
            </button>
            <div className="flex gap-2 justify-end">
              <button className="btn btn-ghost btn-sm" onClick={() => setShowAddRow(false)}>Cancel</button>
              <button className="btn btn-career btn-sm" style={{ color: '#fff' }} onClick={addTask}>Add</button>
            </div>
          </div>
        )}
        {loading ? (
          <p style={{ textAlign: 'center', padding: 32, color: 'var(--text-3)' }}>Loading…</p>
        ) : tasks.length === 0 && !showAddRow ? (
          <p style={{ textAlign: 'center', padding: 40, color: 'var(--text-3)', fontStyle: 'italic' }}>No tasks this week — tap "Add task" to start</p>
        ) : (
          groups.map(group => {
            const isWorkGroup = groupBy === 'area' && group.key === WORK_AREA
            return (
            <div
              key={group.key}
              style={{
                display: 'flex', flexDirection: 'column', gap: 8,
                ...(isWorkGroup ? { background: 'rgba(100,116,139,0.08)', borderLeft: '3px solid #64748b', borderRadius: 'var(--radius)', padding: '6px 8px 8px' } : {}),
              }}
            >
              {group.label !== null && (
              <div style={{ padding: '4px 2px' }}>
                {groupBy === 'area' ? (
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 600, color: group.color, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    {group.label}
                  </span>
                ) : (
                  <div className="flex items-center gap-3">
                    {group.goal && <ArcRing value={group.pct} max={100} size={28} strokeWidth={3} color="var(--career)" label={`${group.pct}%`} fontSize={8} />}
                    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>{group.label}</span>
                  </div>
                )}
              </div>
              )}
              {group.tasks.length === 0 && groupBy === 'goal' && (
                <p style={{ fontSize: 12, color: 'var(--text-3)', fontStyle: 'italic', padding: '4px 2px' }}>
                  No tasks this week
                  {group.goal && (
                    <button className="btn btn-xs btn-ghost" style={{ marginLeft: 8 }} onClick={() => { setNewTask(p => ({ ...p, goal_id: group.key, area: group.goal.category === 'Wellness' ? 'Health/Wellness' : group.goal.category })); setShowAddRow(true) }}>
                      + Add task
                    </button>
                  )}
                </p>
              )}
              {group.tasks.map(task => (
                <WeeklyTaskCard
                  key={task.id}
                  task={task}
                  areaColor={areaColor}
                  goals={goals}
                  expanded={expandedTask === task.id}
                  onToggleExpand={id => setExpandedTask(expandedTask === id ? null : id)}
                  onToggle={toggleTask}
                  onUpdateField={(field, value) => updateTaskField(task.id, field, value)}
                  onDismiss={reason => dismissTask(task.id, reason)}
                  onToggleSubtask={subId => toggleSubtask(task, subId)}
                  onAddSubtask={text => addSubtask(task, text)}
                  onEditSubtask={(subId, text) => editSubtaskText(task, subId, text)}
                  onRemoveSubtask={subId => removeSubtask(task, subId)}
                  onReorderSubtasks={subs => reorderSubtasks(task, subs)}
                  onPushNextWeek={pushToNextWeek}
                  onSendToBusiness={isBusinessMember ? setSendingToBusiness : null}
                  onTogglePriority={togglePriority}
                  onDelete={deleteTask}
                />
              ))}
            </div>
          )})
        )}
      </div>

      {/* Dismissed tasks log */}
      {dismissedTasks.length > 0 && (
        <div className="card mt-4" style={{ padding: '12px 16px' }}>
          <button
            onClick={() => setShowDismissedLog(v => !v)}
            style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--text-3)' }}
          >
            {showDismissedLog ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            <Ban size={13} />
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>Dismissed this week ({dismissedTasks.length})</span>
          </button>
          {showDismissedLog && (
            <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {dismissedTasks.map(task => (
                <div key={task.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '8px 10px', background: 'var(--bg-2)', borderRadius: 'var(--radius)', borderLeft: '2px solid var(--border)' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: 13, color: 'var(--text-2)', opacity: 0.7 }}>{task.specific_task}</p>
                    {task.dismissed_reason ? (
                      <p style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 3, fontStyle: 'italic' }}>"{task.dismissed_reason}"</p>
                    ) : (
                      <p style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 3, fontStyle: 'italic' }}>No note left — what happened to this one?</p>
                    )}
                  </div>
                  <button
                    className="btn btn-xs btn-ghost"
                    style={{ flexShrink: 0 }}
                    onClick={() => undismissTask(task.id)}
                    title="Restore to active tasks"
                  >
                    <RotateCcw size={11} /> Restore
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* This week's calendar */}
      <div className="card mt-4">
        <Link to="/calendar" className="flex items-center justify-between mb-4" style={{ textDecoration: 'none', color: 'inherit' }}>
          <h3>This week's calendar</h3>
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-3)' }}>Mon → Sun</p>
        </Link>
        <WeeklyAgenda weekStart={weekStartStr} />
      </div>

      <div className="mt-4">
        <BrainDump />
      </div>

      {detailGoal && (
        <GoalDetailPanel
          goal={detailGoal}
          milestones={milestones}
          weekTasks={tasks}
          onClose={() => setDetailGoal(null)}
        />
      )}
      {detailTask && (
        <TaskDetailPanel
          task={tasks.find(t => t.id === detailTask.id) || detailTask}
          goals={goals}
          onClose={() => setDetailTask(null)}
          onUpdateField={(field, value) => updateTaskField(detailTask.id, field, value)}
          onDismiss={reason => { dismissTask(detailTask.id, reason); setDetailTask(null) }}
          onToggleSubtask={subId => toggleSubtask(tasks.find(t => t.id === detailTask.id) || detailTask, subId)}
          onAddSubtask={text => addSubtask(tasks.find(t => t.id === detailTask.id) || detailTask, text)}
          onEditSubtask={(subId, text) => editSubtaskText(tasks.find(t => t.id === detailTask.id) || detailTask, subId, text)}
          onRemoveSubtask={subId => removeSubtask(tasks.find(t => t.id === detailTask.id) || detailTask, subId)}
          onReorderSubtasks={subs => reorderSubtasks(tasks.find(t => t.id === detailTask.id) || detailTask, subs)}
          onPushNextWeek={task => { pushToNextWeek(task); setDetailTask(null) }}
          onSendToBusiness={isBusinessMember ? task => { setSendingToBusiness(task); setDetailTask(null) } : null}
        />
      )}
      {showReview && <WeeklyReviewModal weekStart={weekStartStr} incompleteTasks={tasks.filter(t => !t.complete && !t.dismissed)} onClose={() => setShowReview(false)} onComplete={() => { setShowReview(false); carryForwardIncomplete() }} />}
      {showCarryForwardReview && <CarryForwardReviewModal incompleteTasks={tasks.filter(t => !t.complete && !t.dismissed)} onConfirm={confirmCarryForward} onClose={() => setShowCarryForwardReview(false)} />}
      {showPastReviews && <PastReviews onClose={() => setShowPastReviews(false)} />}
      {showBusinessPicker && <BusinessPicker to="week" date={weekStartStr} onPulled={row => setTasks(prev => [...prev, row])} onClose={() => setShowBusinessPicker(false)} />}
      {sendingToBusiness && <SendToBusiness from="week" source={sendingToBusiness} onSent={row => setTasks(prev => prev.map(t => t.id === row.id ? { ...t, ...row } : t))} onClose={() => setSendingToBusiness(null)} />}
      {showGoalPicker && <GoalTaskPicker goals={quarterGoals} milestones={milestones} milestoneTasks={milestoneTasks} onSelect={pullFromGoalTask} onClose={() => setShowGoalPicker(false)} />}

    </div>
  )
}
