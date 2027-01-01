import '../../insights.css'
import { useEffect, useState } from 'react'
import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import ArcRing from '../ui/ArcRing'

const GOLD = 'var(--creative)'
const PIE_COLORS = [GOLD, 'var(--career)', 'var(--personal)', 'var(--finance)', 'var(--wellness)', '#8a5cd4', 'var(--text-3)']

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div style={{ background: 'var(--card-bg)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '8px 12px', fontSize: 12, boxShadow: 'var(--shadow-card)' }}>
      <p style={{ color: 'var(--text-3)', marginBottom: 4, fontFamily: 'var(--font-mono)', fontSize: 10 }}>{label}</p>
      {payload.map(p => <p key={p.name} style={{ color: p.color || 'var(--text)' }}>{p.name}: {typeof p.value === 'number' ? p.value.toFixed(1) : p.value}</p>)}
    </div>
  )
}

function Empty({ children }) {
  return <p style={{ padding: '20px 0', textAlign: 'center', color: 'var(--text-3)', fontStyle: 'italic' }}>{children}</p>
}

// Where your ideas have got to. These used to be on Insights.
export default function ContentNumbers() {
  const { user } = useAuth()
  const [held, setHeld] = useState(null)
  useEffect(() => {
    let live = true
    Promise.all([
      supabase.from('content_ideas').select('title,pillar,status,batch,posted_date,created_at').eq('user_id', user.id),
      supabase.from('content_batches').select('id,name').eq('user_id', user.id),
    ]).then(([ideas, batches]) => { if (live) setHeld({ contentIdeas: ideas.data || [], contentBatches: batches.data || [], failed: !!(ideas.error || batches.error) }) })
    return () => { live = false }
  }, [user.id])
  if (!held) return null
  const { contentIdeas, contentBatches, failed } = held
  if (failed) return <Empty>Your numbers didn’t load. Refresh the page to try again.</Empty>
  if (!contentIdeas.length && !contentBatches.length) return null

  const statusCounts = {}
  contentIdeas.forEach(i => { const key = i.status || 'Idea'; statusCounts[key] = (statusCounts[key] || 0) + 1 })
  const contentStatusData = Object.entries(statusCounts).map(([name, value]) => ({ name, value }))

  const pillarCounts = {}
  contentIdeas.forEach(i => { if (i.pillar) pillarCounts[i.pillar] = (pillarCounts[i.pillar] || 0) + 1 })
  const contentPillarData = Object.entries(pillarCounts).map(([name, value]) => ({ name, value }))

  const batchCompletionData = contentBatches.map(b => {
    const ideas = contentIdeas.filter(i => i.batch === b.name)
    const posted = ideas.filter(i => i.status === 'Posted').length
    return { name: b.name, pct: ideas.length ? Math.round((posted / ideas.length) * 100) : 0, total: ideas.length, posted }
  })

  const postedWithDates = contentIdeas.filter(i => i.status === 'Posted' && i.posted_date && i.created_at)
  const avgDaysToPost = postedWithDates.length
    ? Math.round(postedWithDates.reduce((s, i) => s + differenceInCalendarDays(parseISO(i.posted_date), parseISO(i.created_at.slice(0, 10))), 0) / postedWithDates.length)
    : null

  const lastPosted = contentIdeas.filter(i => i.status === 'Posted' && i.posted_date).sort((a, b) => b.posted_date.localeCompare(a.posted_date))[0] || null

  return (
    <section style={{ marginTop: 32 }}>
      <h3 className="mb-4">Your ideas in numbers</h3>
      <div className="content-numbers">
      <div className="card">
          <h3 className="mb-4">Ideas by stage</h3>
          {contentStatusData.length === 0 ? <Empty>No content ideas yet.</Empty> : (
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={contentStatusData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={2}>
                  {contentStatusData.map((entry, i) => <Cell key={entry.name} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip content={<CustomTooltip />} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      <div className="card">
          <h3 className="mb-4">Ideas by topic</h3>
          {contentPillarData.length === 0 ? <Empty>No content ideas yet.</Empty> : (
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={contentPillarData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={2}>
                  {contentPillarData.map((entry, i) => <Cell key={entry.name} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip content={<CustomTooltip />} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      <div className="card">
          <h3 className="mb-4">Last posted</h3>
          {lastPosted ? (
            <div>
              <p style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>{lastPosted.title}</p>
              <p className="mono" style={{ fontSize: 11, color: GOLD }}>Posted {format(parseISO(lastPosted.posted_date), 'd MMM yyyy')}</p>
            </div>
          ) : (
            <Empty>Nothing posted yet.</Empty>
          )}
        </div>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
          <h3 className="mb-4" style={{ alignSelf: 'flex-start' }}>From idea to posted</h3>
          {avgDaysToPost === null ? <Empty>No posted ideas with dates yet.</Empty> : (
            <>
              <p style={{ fontSize: '2.4rem', fontWeight: 700, color: GOLD, fontFamily: 'var(--font-serif)' }}>{avgDaysToPost}</p>
              <p className="mono" style={{ fontSize: 11, color: 'var(--text-3)' }}>days on average</p>
            </>
          )}
        </div>
      <div className="card">
          <h3 className="mb-4">How each batch is going</h3>
          {batchCompletionData.length === 0 ? <Empty>No content batches yet.</Empty> : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 14 }}>
              {batchCompletionData.map(b => (
                <div key={b.name} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                  <ArcRing value={b.pct} max={100} size={72} strokeWidth={6} color={GOLD} label={`${b.pct}%`} fontSize={12} />
                  <p style={{ fontSize: 11, textAlign: 'center', color: 'var(--text-2)' }}>{b.name}</p>
                  <p className="mono" style={{ fontSize: 9, color: 'var(--text-3)' }}>{b.posted}/{b.total} posted</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
