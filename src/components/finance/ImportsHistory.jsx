import { useState, useEffect } from 'react'
import { Undo2, FileText, Camera } from 'lucide-react'
import { supabase } from '../../lib/supabase'

async function fetchImports(userId) {
  const { data } = await supabase
    .from('transaction_imports')
    .select('id, source, file_name, account_label, date_range_start, date_range_end, status, transaction_count, created_at, committed_at')
    .eq('user_id', userId)
    .neq('status', 'cancelled')
    .order('created_at', { ascending: false })
    .limit(30)
  return data || []
}

// Lists past statement/screenshot imports so a bad import can be undone —
// undoing removes every expense it created (matched by import_id) and
// marks the batch 'undone'; it never touches rows from any other import.
export default function ImportsHistory({ userId, onUndone }) {
  const [imports, setImports] = useState([])
  const [loading, setLoading] = useState(true)
  const [undoingId, setUndoingId] = useState(null)

  useEffect(() => {
    (async () => {
      setImports(await fetchImports(userId))
      setLoading(false)
    })()
  }, [userId])

  async function undoImport(imp) {
    if (!window.confirm(`Remove all ${imp.transaction_count} transaction${imp.transaction_count === 1 ? '' : 's'} from this import? This can't be undone.`)) return
    setUndoingId(imp.id)
    await supabase.from('variable_expenses').delete().eq('import_id', imp.id)
    await supabase.from('transaction_imports').update({ status: 'undone', undone_at: new Date().toISOString() }).eq('id', imp.id)
    setUndoingId(null)
    setImports(await fetchImports(userId))
    onUndone?.()
  }

  if (loading) return null
  if (imports.length === 0) {
    return <p style={{ fontSize: 13, color: 'var(--text-3)' }}>No imports yet — use "Import transactions" to bring in a bank statement or photos.</p>
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {imports.map(imp => (
        <div key={imp.id} className="card" style={{ padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
          {imp.source === 'screenshot' ? <Camera size={15} color="var(--text-3)" /> : <FileText size={15} color="var(--text-3)" />}
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ fontSize: 13, fontWeight: 500 }}>
              {imp.file_name || (imp.source === 'screenshot' ? 'Photos' : 'Statement')}
              {imp.account_label ? ` · ${imp.account_label}` : ''}
            </p>
            <p className="mono" style={{ fontSize: 10.5, color: 'var(--text-3)' }}>
              {imp.date_range_start ? `${imp.date_range_start} → ${imp.date_range_end}` : ''}
              {imp.date_range_start ? ' · ' : ''}
              {imp.transaction_count} transaction{imp.transaction_count === 1 ? '' : 's'}
              {imp.status === 'pending_review' ? ' · awaiting review' : ''}
              {imp.status === 'undone' ? ' · undone' : ''}
            </p>
          </div>
          {imp.status === 'committed' && (
            <button className="btn btn-xs btn-ghost" disabled={undoingId === imp.id} onClick={() => undoImport(imp)}>
              <Undo2 size={11} /> {undoingId === imp.id ? 'Undoing…' : 'Undo'}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
