import { useState, useEffect } from 'react'
import { format, startOfWeek, subWeeks, parseISO } from 'date-fns'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { getQuarterYear } from '../../lib/constants'
import { Zap, Trophy, Check } from 'lucide-react'

const WEEKS_SHOWN = 8
const ENERGY_LABELS = { 1: 'Depleted', 2: 'Low', 3: 'OK', 4: 'Good', 5: 'Energised' }

function weekStartOf(date) {
  return format(startOfWeek(date, { weekStartsOn: 1 }), 'yyyy-MM-dd')
}

// Ten-second weekly check-in: rate your energy and log one win.
// Energy is stored on this week's weekly_reviews row; the win goes straight
// into Quarterly wins so the year-end review isn't missing anything.
export default function WeeklyPulse() {
  const { user } = useAuth()
  const thisWeek = weekStartOf(new Date())
  const [history, setHistory] = useState([]) // [{ week_start, energy_level }]
  const [energy, setEnergy] = useState(null)
  const [win, setWin] = useState('')
  const [savedWin, setSavedWin] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => { if (user) load() }, [user])

  async function load() {
    const from = weekStartOf(subWeeks(new Date(), WEEKS_SHOWN - 1))
    const { data } = await supabase
      .from('weekly_reviews')
      .select('week_start, energy_level')
      .eq('user_id', user.id)
      .gte('week_start', from)
      .order('week_start')
    setHistory(data || [])
    const current = (data || []).find(r => r.week_start === thisWeek)
    setEnergy(current?.energy_level ?? null)
  }

  async function saveEnergy(level) {
    setEnergy(level)
    const { error } = await supabase
      .from('weekly_reviews')
      .upsert({ user_id: user.id, week_start: thisWeek, energy_level: level }, { onConflict: 'user_id,week_start' })
    if (error) { alert(`Couldn't save energy: ${error.message}`); return }
    setHistory(prev => {
      const rest = prev.filter(r => r.week_start !== thisWeek)
      return [...rest, { week_start: thisWeek, energy_level: level }].sort((a, b) => a.week_start.localeCompare(b.week_start))
    })
  }

  async function saveWin() {
    const text = win.trim()
    if (!text || saving) return
    setSaving(true)
    const { error } = await supabase.from('quarterly_wins').insert({ user_id: user.id, quarter: getQuarterYear(), text })
    setSaving(false)
    if (error) { alert(`Couldn't save win: ${error.message}`); return }
    setSavedWin(text)
    setWin('')
  }

  // Bars for the last N weeks, oldest first; missing weeks show as gaps.
  const weeks = Array.from({ length: WEEKS_SHOWN }, (_, i) => weekStartOf(subWeeks(new Date(), WEEKS_SHOWN - 1 - i)))
  const byWeek = Object.fromEntries(history.map(r => [r.week_start, r.energy_level]))
  const logged = weeks.map(w => byWeek[w]).filter(v => v != null)
  const lowStreak = logged.length >= 2 && logged.slice(-2).every(v => v <= 2)

  return (
    <div className="card mb-5" style={{ padding: '14px 16px' }}>
      <div className="flex items-center justify-between gap-3 wrap">
        <div>
          <h3 style={{ fontSize: '0.95rem' }}>This week's pulse</h3>
          <p style={{ fontSize: 11, color: 'var(--text-3)' }}>Ten seconds: how's your energy, and what's one win?</p>
        </div>
        <div className="flex items-end gap-1" title="Energy over the last 8 weeks" aria-label="Energy over the last 8 weeks">
          {weeks.map(w => {
            const v = byWeek[w]
            return (
              <div key={w} title={`w/c ${format(parseISO(w), 'd MMM')}: ${v ? `${v}/5` : 'not logged'}`}
                style={{
                  width: 8, height: v ? 6 + v * 5 : 4, borderRadius: 2,
                  background: v == null ? 'var(--bg-3)' : v <= 2 ? 'var(--warning)' : 'var(--career)',
                  opacity: w === thisWeek ? 1 : 0.75,
                }}
              />
            )
          })}
        </div>
      </div>

      <div className="flex items-center gap-2 mt-3 wrap">
        <Zap size={13} style={{ color: 'var(--text-3)' }} />
        <span style={{ fontSize: 12, color: 'var(--text-2)' }}>Energy</span>
        {[1, 2, 3, 4, 5].map(n => (
          <button
            key={n}
            type="button"
            onClick={() => saveEnergy(n)}
            title={ENERGY_LABELS[n]}
            className={`btn btn-xs ${energy === n ? '' : 'btn-ghost'}`}
            style={energy === n ? { background: n <= 2 ? 'var(--warning)' : 'var(--career)', color: '#fff', border: 'none', minWidth: 28 } : { minWidth: 28 }}
          >
            {n}
          </button>
        ))}
        {energy != null && <span style={{ fontSize: 11, color: 'var(--text-3)' }}>{ENERGY_LABELS[energy]}</span>}
      </div>

      <div className="flex items-center gap-2 mt-2">
        <Trophy size={13} style={{ color: 'var(--text-3)', flexShrink: 0 }} />
        <input
          value={win}
          onChange={e => setWin(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') saveWin() }}
          placeholder="One win this week — it goes into Quarterly wins"
          style={{ flex: 1, fontSize: 12, padding: '4px 8px' }}
        />
        <button className="btn btn-xs btn-career" style={{ color: '#fff' }} onClick={saveWin} disabled={saving || !win.trim()}>
          Log
        </button>
      </div>
      {savedWin && (
        <p className="flex items-center gap-1" style={{ fontSize: 11, color: 'var(--success)', marginTop: 6 }}>
          <Check size={11} /> Added to {getQuarterYear()} wins: “{savedWin}”
        </p>
      )}

      {lowStreak && (
        <p style={{ fontSize: 12, color: 'var(--warning)', marginTop: 8, lineHeight: 1.4 }}>
          Two low-energy weeks in a row. Switch to your low-energy minimums this week rather than pushing the full plan.
        </p>
      )}
    </div>
  )
}
