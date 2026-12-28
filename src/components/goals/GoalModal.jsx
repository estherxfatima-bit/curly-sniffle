import { useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { GOAL_CATEGORIES, GOAL_TIMEFRAMES, getCurrentQuarter, PRIORITY_LEVELS, PRIORITY_LABELS, QUARTERLY_TRACKING_TYPES, YEARLY_TRACKING_TYPES, TRACKING_TYPE_LABELS, followsMoney } from '../../lib/constants'
import useLockBodyScroll from '../../hooks/useLockBodyScroll'
import { X } from 'lucide-react'
import FollowMoney from './FollowMoney'

export default function GoalModal({ goal, defaults, goals, onClose, onSave }) {
  useLockBodyScroll()
  const { user } = useAuth()
  const isNew = !goal?.id
  const [money, setMoney] = useState(() => { const key = ['debt_id', 'savings_account_id', 'investment_id'].find(k => goal?.[k]); return key ? { key, id: goal[key] } : null })
  const follows = !!money
  const isYearly = (goal?.quarter || defaults?.quarter || getCurrentQuarter()) === 'Year'
  const trackingOptions = isYearly ? YEARLY_TRACKING_TYPES : QUARTERLY_TRACKING_TYPES

  const [form, setForm] = useState({
    category: goal?.category || defaults?.category || GOAL_CATEGORIES[0],
    primary_goal: goal?.primary_goal || '',
    description: goal?.description || '',
    key_actions: goal?.key_actions || '',
    success_metrics: goal?.success_metrics || '',
    minimum_action: goal?.minimum_action || '',
    quarter: goal?.quarter || defaults?.quarter || getCurrentQuarter(),
    year: goal?.year || defaults?.year || new Date().getFullYear(),
    parent_goal_id: goal?.parent_goal_id || defaults?.parent_goal_id || '',
    priority_level: goal?.priority_level || '',
    tracking_type: (goal?.tracking_type === 'tasks' ? 'milestone' : goal?.tracking_type) || (isYearly ? 'theme' : 'milestone'),
    metric_current: goal?.metric_current ?? '',
    metric_target: goal?.metric_target ?? '',
    metric_unit: goal?.metric_unit || '',
  })
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))


  async function save() {
    if (!form.primary_goal.trim()) return
    if (money?.needsAim && !(Number(money.aim) > 0)) { setSaveError(`add how much you’re aiming for in ${money.name}.`); return }
    setSaving(true)
    setSaveError('')
    if (money?.needsAim) { // the amount lives in Finance, where only you can see it
      const { error } = await supabase.from(money.table).update({ target_amount: Number(money.aim) }).eq('id', money.id)
      if (error) { setSaving(false); setSaveError('check your connection and try again.'); return }
    }
    const level = form.quarter === 'Year' ? 'yearly' : 'quarterly'
    const payload = {
      category: form.category,
      primary_goal: form.primary_goal,
      description: form.description || null,
      key_actions: form.key_actions,
      success_metrics: form.success_metrics,
      minimum_action: form.minimum_action.trim() || null,
      quarter: form.quarter,
      year: Number(form.year),
      level,
      parent_goal_id: form.parent_goal_id && form.parent_goal_id !== goal?.id ? form.parent_goal_id : null,
      priority_level: form.priority_level || null,
      tracking_type: form.tracking_type,
      metric_current: form.tracking_type === 'metric' && form.metric_current !== '' ? Number(form.metric_current) : null,
      metric_target: form.tracking_type === 'metric' && form.metric_target !== '' ? Number(form.metric_target) : null,
      metric_unit: form.tracking_type === 'metric' ? form.metric_unit : null,
      debt_id: null, savings_account_id: null, investment_id: null,
      ...(money && { [money.key]: money.id, tracking_type: 'metric' }),
      updated_at: new Date().toISOString(),
    }
    const { data, error } = isNew
      ? await supabase.from('goals').insert({ ...payload, user_id: user.id }).select().single()
      : await supabase.from('goals').update(payload).eq('id', goal.id).select().single()
    setSaving(false)
    if (error) { setSaveError(error.message); return }
    onSave(data)
  }

  return createPortal(
    <div className="modal-overlay">
      <div className="modal scale-in">
        <div className="modal-header">
          <h2 style={{ fontSize: '1.3rem' }}>{isNew ? 'Add goal' : 'Edit goal'}</h2>
          <button className="btn-icon btn" onClick={onClose}><X size={16} /></button>
        </div>

        <div className="flex gap-2 mb-1">
          <div className="form-group" style={{ flex: 1 }}>
            <label>Year</label>
            <input type="number" value={form.year} onChange={e => set('year', e.target.value)} />
          </div>
          <div className="form-group" style={{ flex: 1 }}>
            <label>Timeframe</label>
            <select
              value={form.quarter}
              onChange={e => {
                const q = e.target.value
                const nowYearly = q === 'Year'
                set('quarter', q)
                set('tracking_type', nowYearly ? 'theme' : 'milestone')
              }}
            >
              {GOAL_TIMEFRAMES.map(q => <option key={q} value={q}>{q === 'Year' ? 'Year (whole year)' : q}</option>)}
            </select>
          </div>
        </div>

        {form.quarter !== 'Year' && (
          <div className="form-group">
            <label>Break down from yearly goal</label>
            <select value={form.parent_goal_id} onChange={e => set('parent_goal_id', e.target.value)}>
              <option value="">None</option>
              {(goals || [])
                .filter(g => g.quarter === 'Year' && g.year === Number(form.year) && g.id !== goal?.id)
                .map(g => <option key={g.id} value={g.id}>{g.primary_goal}</option>)}
            </select>
          </div>
        )}

        <div className="form-group">
          <label>Priority</label>
          <select value={form.priority_level} onChange={e => set('priority_level', e.target.value)}>
            <option value="">No priority</option>
            {PRIORITY_LEVELS.map(p => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}
          </select>
        </div>
        <div className="form-group">
          <label>Category</label>
          <select value={form.category} onChange={e => set('category', e.target.value)}>
            {GOAL_CATEGORIES.map(c => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div className="form-group">
          <label>Primary goal</label>
          <input value={form.primary_goal} onChange={e => set('primary_goal', e.target.value)} placeholder="What do you want to achieve?" />
        </div>
        <div className="form-group">
          <label>Description <span style={{ fontWeight: 400, color: 'var(--text-3)', fontSize: 14 }}>(optional — context, motivation, or notes)</span></label>
          <textarea value={form.description} onChange={e => set('description', e.target.value)} placeholder="Why does this goal matter? Any extra context…" style={{ minHeight: 60 }} />
        </div>
        <div className="form-group">
          <label>Key actions <span style={{ fontWeight: 400, color: 'var(--text-3)', fontSize: 14 }}>(what to keep doing)</span></label>
          <textarea value={form.key_actions} onChange={e => set('key_actions', e.target.value)} placeholder="The 2–3 things you need to do consistently…" style={{ minHeight: 70 }} />
        </div>
        <div className="form-group">
          <label>Done when</label>
          <textarea value={form.success_metrics} onChange={e => set('success_metrics', e.target.value)} placeholder="How will you know you've achieved this? (descriptive only — doesn't drive progress)" style={{ minHeight: 50 }} />
        </div>
        <div className="form-group">
          <label>Low-energy minimum <span style={{ fontWeight: 400, color: 'var(--text-3)', fontSize: 14 }}>(the smallest version that still counts on a hard week)</span></label>
          <input value={form.minimum_action} onChange={e => set('minimum_action', e.target.value)} placeholder="e.g. One post a week · one 30-minute edit session" />
        </div>

        {(form.category === 'Financial' || follows) && <FollowMoney userId={user.id} value={money} onChange={m => { setMoney(m); setSaveError(''); if (!m && follows && followsMoney(goal)) set('tracking_type', form.quarter === 'Year' ? 'theme' : 'milestone') }} />}

        {!follows && <div className="form-group">
          <label>Tracking</label>
          <div className="flex gap-2">
            {trackingOptions.map(t => (
              <button
                key={t}
                type="button"
                className={`btn btn-sm ${form.tracking_type === t ? '' : 'btn-ghost'}`}
                style={form.tracking_type === t ? { background: 'var(--career)', color: '#fff', border: 'none' } : {}}
                onClick={() => set('tracking_type', t)}
              >
                {TRACKING_TYPE_LABELS[t]}
              </button>
            ))}
          </div>
        </div>}

        {form.tracking_type === 'metric' && !follows && (
          <>
            <div className="flex gap-2">
              <div className="form-group" style={{ flex: 1 }}>
                <label>Current value</label>
                <input type="number" value={form.metric_current} onChange={e => set('metric_current', e.target.value)} />
              </div>
              <div className="form-group" style={{ flex: 1 }}>
                <label>Target value</label>
                <input type="number" value={form.metric_target} onChange={e => set('metric_target', e.target.value)} />
              </div>
              <div className="form-group" style={{ flex: 1 }}>
                <label>Unit</label>
                <input value={form.metric_unit} onChange={e => set('metric_unit', e.target.value)} placeholder="£" />
              </div>
            </div>
            <p style={{ fontSize: 14, color: 'var(--text-3)', marginTop: -8, marginBottom: 12 }}>
              Going over target is fine — progress can exceed 100%.
            </p>
          </>
        )}

        {isNew && !follows && form.tracking_type === 'milestone' && <p style={{ fontSize: 14, color: 'var(--text-2)', marginBottom: 12 }}>You can add milestones once it’s saved.</p>}

        {form.tracking_type === 'theme' && !follows && (
          <p style={{ fontSize: 14, color: 'var(--text-3)', marginBottom: 12 }}>
            Theme goals have no fixed percentage — progress is "X of Y" quarterly goals completed, linked via their own "Break down from yearly goal" field. Link them from the quarterly goal's edit modal.
          </p>
        )}

        {saveError && (
          <p style={{ fontSize: 14.5, color: 'var(--danger)', marginBottom: 8, padding: '8px 10px', background: 'color-mix(in srgb, var(--danger) 10%, transparent)', borderRadius: 6 }}>
            Could not save: {saveError}
          </p>
        )}

        <div className="flex gap-2 justify-end">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-career" style={{ color: '#fff' }} onClick={save} disabled={saving}>
            {saving ? 'Saving…' : isNew ? 'Add goal' : 'Save changes'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
