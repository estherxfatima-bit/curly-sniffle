import { useState, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Upload, X, Check, AlertCircle } from 'lucide-react'
import useLockBodyScroll from '../../hooks/useLockBodyScroll'
import {
  VARIABLE_CATS, CAT_EMOJI,
  parseStatementCSV, statementTxnHash, merchantKeyword, matchCategoryRule,
} from '../../lib/financeUtils'

// Upload a bank statement CSV export, review the parsed transactions (each
// pre-categorised from past corrections where possible), then import.
// Any row where the category gets changed from "Other" teaches a new rule
// so the same merchant is recognised next time.
export default function StatementImport({ rules, existingHashes, onImport, onClose }) {
  useLockBodyScroll()
  const fileRef = useRef(null)
  const [rows, setRows] = useState(null) // null = no file parsed yet
  const [parseError, setParseError] = useState(null)
  const [fileName, setFileName] = useState('')
  const [importing, setImporting] = useState(false)

  function handleFile(file) {
    setFileName(file.name)
    const reader = new FileReader()
    reader.onload = e => {
      const { transactions, error } = parseStatementCSV(e.target.result)
      if (error) { setParseError(error); setRows(null); return }
      setParseError(null)
      setRows(transactions.map(t => {
        const hash = statementTxnHash(t.date, t.amount, t.description)
        const duplicate = existingHashes.has(hash)
        const matched = t.isExpense ? matchCategoryRule(t.description, rules) : null
        return {
          ...t,
          hash,
          duplicate,
          category: matched || 'Other',
          autoMatched: !!matched,
          included: t.isExpense && !duplicate,
        }
      }))
    }
    reader.readAsText(file)
  }

  function updateRow(idx, patch) {
    setRows(prev => prev.map((r, i) => i === idx ? { ...r, ...patch } : r))
  }

  const includedRows = rows?.filter(r => r.included) || []
  const needsReviewCount = includedRows.filter(r => r.category === 'Other' && !r.autoMatched).length

  async function handleImport() {
    if (!includedRows.length) return
    setImporting(true)
    try {
      // A row teaches a rule when the user picked a real category for a
      // transaction that wasn't already auto-matched.
      const newRules = includedRows
        .filter(r => !r.autoMatched && r.category !== 'Other')
        .map(r => ({ keyword: merchantKeyword(r.description), category: r.category }))
        .filter(r => r.keyword)
      await onImport(includedRows, newRules)
      onClose()
    } finally {
      setImporting(false)
    }
  }

  return createPortal(
    <>
      <div
        style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', background: 'rgba(13,8,5,0.45)', zIndex: 1100, backdropFilter: 'blur(2px)', WebkitBackdropFilter: 'blur(2px)' }}
        onClick={onClose}
      />
      <div style={{
        position: 'fixed', top: 0, right: 0, bottom: 0,
        width: 560, maxWidth: '95vw',
        background: 'var(--card-bg)',
        borderLeft: '1px solid var(--border)',
        boxShadow: 'var(--shadow-lg)',
        zIndex: 1200,
        display: 'flex', flexDirection: 'column',
        animation: 'slideRight 0.22s ease',
      }}>
        <div style={{ padding: '22px 24px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
          <h3 style={{ fontSize: '1rem' }}>Import bank statement</h3>
          <button className="btn-icon" onClick={onClose}><X size={16} /></button>
        </div>

        <div style={{ flex: 1, overflow: 'auto', padding: '20px 24px' }}>
          {!rows && (
            <>
              <p style={{ fontSize: 13, color: 'var(--text-2)', marginBottom: 14, lineHeight: 1.6 }}>
                Export a CSV from your online banking (usually under Statements or Transactions), then upload it here.
                Works with Monzo, Starling, and most high-street bank exports.
              </p>
              <div
                onClick={() => fileRef.current?.click()}
                style={{
                  border: '2px dashed var(--border)', borderRadius: 'var(--radius)',
                  padding: '32px 20px', textAlign: 'center', cursor: 'pointer', color: 'var(--text-3)',
                }}
              >
                <Upload size={22} style={{ marginBottom: 8 }} />
                <p style={{ fontSize: 13 }}>Click to choose a CSV file</p>
              </div>
              <input
                ref={fileRef} type="file" accept=".csv,text/csv"
                style={{ display: 'none' }}
                onChange={e => e.target.files[0] && handleFile(e.target.files[0])}
              />
              {parseError && (
                <div className="flex items-center gap-2" style={{ marginTop: 14, color: 'var(--danger)', fontSize: 12 }}>
                  <AlertCircle size={14} /> {parseError}
                </div>
              )}
            </>
          )}

          {rows && (
            <>
              <div className="flex items-center justify-between mb-3">
                <p style={{ fontSize: 12, color: 'var(--text-3)' }} className="mono">{fileName} · {rows.length} rows found</p>
                <button className="btn btn-xs btn-ghost" onClick={() => { setRows(null); setFileName('') }}>Choose different file</button>
              </div>
              {needsReviewCount > 0 && (
                <p style={{ fontSize: 12, color: 'var(--warning)', marginBottom: 10 }}>
                  {needsReviewCount} transaction{needsReviewCount === 1 ? '' : 's'} need a category — pick one and it'll be remembered for next time.
                </p>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {rows.map((r, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px',
                      borderRadius: 8, background: 'var(--bg-2)',
                      opacity: r.included ? 1 : 0.5,
                      border: (r.included && r.category === 'Other' && !r.autoMatched) ? '1px solid var(--warning)' : '1px solid transparent',
                    }}
                  >
                    <input
                      type="checkbox" checked={r.included}
                      onChange={e => updateRow(idx, { included: e.target.checked })}
                      title={!r.isExpense ? 'Incoming money — unchecked by default' : r.duplicate ? 'Looks like a duplicate of something already imported' : ''}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.description}</p>
                      <p className="mono" style={{ fontSize: 10, color: 'var(--text-3)' }}>
                        {r.date}{!r.isExpense ? ' · incoming' : ''}{r.duplicate ? ' · possible duplicate' : ''}{r.autoMatched ? ' · auto-categorised' : ''}
                      </p>
                    </div>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 500, whiteSpace: 'nowrap' }}>£{r.amount.toFixed(2)}</span>
                    <select
                      value={r.category}
                      disabled={!r.included}
                      onChange={e => updateRow(idx, { category: e.target.value })}
                      style={{ fontSize: 11, width: 108, flexShrink: 0 }}
                    >
                      {VARIABLE_CATS.map(c => <option key={c} value={c}>{CAT_EMOJI[c]} {c}</option>)}
                    </select>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {rows && (
          <div style={{ padding: '16px 24px', borderTop: '1px solid var(--border)', flexShrink: 0 }}>
            <button
              className="btn btn-finance w-full"
              style={{ color: '#fff', justifyContent: 'center' }}
              disabled={!includedRows.length || importing}
              onClick={handleImport}
            >
              <Check size={14} /> {importing ? 'Importing…' : `Import ${includedRows.length} transaction${includedRows.length === 1 ? '' : 's'}`}
            </button>
          </div>
        )}
      </div>
    </>,
    document.body
  )
}
