import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { format, parseISO } from 'date-fns'
import { Upload, Camera, X, Check, AlertCircle, ChevronDown, ChevronRight, Trash2, Plus } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { extractTransactionsFromImages } from '../../lib/claude'
import useLockBodyScroll from '../../hooks/useLockBodyScroll'
import {
  VARIABLE_CATS,
  parseStatementCSV, statementTxnHash, merchantKeyword,
  findDuplicateMatch, splitTotalMatches,
} from '../../lib/financeUtils'
import { billFor, debtFor, guessCategory, isOwnMove } from '../../lib/money'

const LAST = 'financeImportLastAccountLabel'
const KINDS = ['Current account', 'Credit card', 'Savings']

// Big photos, and kinds the reader can't open, are made into a smaller JPG first.
async function smaller(file) {
  if (file.size < 1.2e6 && ['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return file
  const src = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = src
    await img.decode()
    const k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight)), canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * k); canvas.height = Math.round(img.naturalHeight * k)
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
    return await new Promise(done => canvas.toBlob(done, 'image/jpeg', .85))
  } catch { throw new Error(`${file.name} can't be opened as a picture. Try a screenshot, JPG or PNG.`) } finally { URL.revokeObjectURL(src) }
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

// Imports both bank statement CSVs and photos of transactions through one
// review flow: parse/extract -> confirm account + date range -> review each
// row (category, exclude, transfer, shared cost, split, duplicate check) ->
// explicit confirm. Nothing reaches variable_expenses before that confirm.
export default function ImportTransactions({ userId, myName, categoryRules, existingExpenses, bills = [], debts = [], accounts = [], onAccounts, onPast, onCommitted, onPayDebt, onClose }) {
  useLockBodyScroll()
  const csvFileRef = useRef(null)
  const imageFileRef = useRef(null)

  const [step, setStep] = useState('choose') // choose | loading | review | done
  const [error, setError] = useState(null)
  const [otherPending, setOtherPending] = useState([]) // other imports awaiting review

  const [importId, setImportId] = useState(null)
  const [fileLabel, setFileLabel] = useState('')
  const [accountLabel, setAccountLabel] = useState(() => {
    try { const last = localStorage.getItem(LAST); return accounts.some(a => a.name === last) ? last : accounts[0]?.name || '' } catch { return accounts[0]?.name || '' }
  })
  const [making, setMaking] = useState(false)
  const [fresh, setFresh] = useState({ name: '', kind: KINDS[0] })
  const [dateStart, setDateStart] = useState('')
  const [dateEnd, setDateEnd] = useState('')
  const [rows, setRows] = useState([])
  const [committing, setCommitting] = useState(false)
  const [importedCount, setImportedCount] = useState(0)

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from('transaction_imports')
        .select('id, source, file_name, transaction_count, created_at')
        .eq('user_id', userId)
        .eq('status', 'pending_review')
        .order('created_at', { ascending: false })
      setOtherPending(data || [])
    })()
  }, [userId])

  async function fetchOtherPendingRows(excludeImportId) {
    const { data } = await supabase
      .from('pending_transactions')
      .select('id, date, description, amount')
      .eq('user_id', userId)
      .neq('import_id', excludeImportId)
    return data || []
  }

  // Shared setup once we have raw candidates, however they were sourced —
  // creates the import batch row, computes duplicate flags against the
  // user's full history plus anything else awaiting review, stages the
  // rows in pending_transactions, and moves to the review screen.
  async function stageCandidates(candidates, src, label) {
    if (candidates.length === 0) {
      setError('No transactions could be read from this. Try a different file or clearer photos.')
      setStep('choose')
      return
    }
    const dates = candidates.map(c => c.date).filter(Boolean).sort()
    const { data: importRow, error: importErr } = await supabase
      .from('transaction_imports')
      .insert({
        user_id: userId, source: src, file_name: label,
        date_range_start: dates[0] || null, date_range_end: dates[dates.length - 1] || null,
        transaction_count: candidates.length,
      })
      .select().single()
    if (importErr) { setError(`Couldn't start this import: ${importErr.message}`); setStep('choose'); return }

    const otherPendingRows = await fetchOtherPendingRows(importRow.id)

    const matchLabels = []
    const toInsert = candidates.map(c => {
      const dup = findDuplicateMatch(c, existingExpenses, otherPendingRows)
      const matchFromExisting = dup.match && existingExpenses.some(e => e.id === dup.match.id)
      matchLabels.push(dup.match ? (dup.match.description || dup.match.name || null) : null)
      const suggested = c.isExpense === false ? 'Other' : guessCategory(c.description, existingExpenses, categoryRules)
      const category = suggested === 'Other' && c.isExpense !== false && c.category ? c.category : suggested
      const matchedDebt = c.isExpense !== false ? debtFor(c.description, debts) : null
      return {
        import_id: importRow.id, user_id: userId,
        date: c.date, description: c.description, amount: c.amount,
        category,
        excluded: c.isExpense === false || !!billFor(c.description, c.amount, bills) || dup.confidence === 'exact' || dup.confidence === 'likely',
        is_transfer: c.isExpense !== false && !matchedDebt && isOwnMove(c.description, accounts, accountLabel, myName),
        is_debt_payment: !!matchedDebt,
        debt_id: matchedDebt?.id || null,
        duplicate_of: matchFromExisting ? dup.match.id : null,
        duplicate_of_pending: dup.match && !matchFromExisting ? dup.match.id : null,
        duplicate_confidence: dup.confidence,
        field_confidence: c.confidence || null,
        source_hash: statementTxnHash(c.date, c.amount, c.description),
      }
    })

    const { data: inserted, error: insertErr } = await supabase
      .from('pending_transactions').insert(toInsert).select()
    if (insertErr) { setError(`Couldn't stage these rows: ${insertErr.message}`); setStep('choose'); return }

    openReview(importRow, inserted, matchLabels)
  }

  function openReview(importRow, pendingRows, matchLabels) {
    setImportId(importRow.id)
    setFileLabel(importRow.file_name || '')
    setDateStart(importRow.date_range_start || '')
    setDateEnd(importRow.date_range_end || '')
    setRows(pendingRows.map((r, i) => ({
      ...r,
      included: !r.excluded,
      guessed: r.category,
      bill: billFor(r.description, Number(r.amount), bills)?.name,
      showSplit: false,
      splits: r.splits || [],
      matchDescription: matchLabels?.[i] ?? (r.duplicate_of ? (existingExpenses.find(e => e.id === r.duplicate_of)?.name || null) : null),
    })))
    setStep('review')
  }

  async function resumeImport(imp) {
    setError(null)
    const { data: pendingRows } = await supabase
      .from('pending_transactions').select('*').eq('import_id', imp.id).order('date')
    openReview(imp, pendingRows || [])
  }

  async function handleCsvFile(file) {
    setStep('loading')
    setError(null)
    const text = await file.text()
    const { transactions, error: parseErr } = parseStatementCSV(text)
    // Some card files list what you bought as plus and what you paid off as minus.
    if (accounts.find(a => a.name === accountLabel)?.kind === 'Credit card' && transactions.filter(t => !t.isExpense).length > transactions.length / 2) transactions.forEach(t => { t.isExpense = !t.isExpense; t.included = t.isExpense })
    if (parseErr) { setError(parseErr); setStep('choose'); return }
    await stageCandidates(transactions, 'statement_csv', file.name)
  }

  async function handleImageFiles(fileList) {
    const files = Array.from(fileList).slice(0, 6), today = format(new Date(), 'yyyy-MM-dd')
    if (!files.length) return
    setStep('loading')
    setError(null)
    try {
      const images = await Promise.all(files.map(async f => { const small = await smaller(f); return { base64: await fileToBase64(small), mimeType: small.type } }))
      // Sent a couple at a time, not all 6 in one request — a handful of
      // full-size screenshots together can push the request past the
      // server's size limit (a 413 error) even though each one alone is fine.
      const extracted = []
      for (let i = 0; i < images.length; i += 2) {
        extracted.push(...await extractTransactionsFromImages(images.slice(i, i + 2), today, VARIABLE_CATS))
      }
      const candidates = extracted
        .filter(t => t.amount != null && t.description)
        .map(t => ({ // No date in the picture: today, marked to check, rather than lost.
          date: t.date || today, description: t.description, amount: Math.abs(t.amount),
          isExpense: t.direction !== 'money_in',
          category: VARIABLE_CATS.find(c => c.toLowerCase() === t.category?.toLowerCase()),
          confidence: t.date ? t.confidence || null : { ...t.confidence, date: 'uncertain' },
        }))
      await stageCandidates(candidates, 'screenshot', `${files.length} photo${files.length === 1 ? '' : 's'}`)
    } catch (e) {
      setError(/run out of AI credit/.test(e.message) ? `${e.message} Or use a bank file instead, which doesn’t need any.` : e.message || 'Could not read these images.')
      setStep('choose')
    }
  }

  function updateRow(idx, patch) {
    setRows(prev => prev.map((r, i) => i === idx ? { ...r, ...patch } : r))
  }

  function toggleSplit(idx) {
    setRows(prev => prev.map((r, i) => i === idx ? {
      ...r,
      showSplit: !r.showSplit,
      splits: r.splits?.length ? r.splits : [{ amount: r.amount, category: r.category }, { amount: 0, category: 'Other' }],
    } : r))
  }

  function updateSplitPart(rowIdx, partIdx, patch) {
    setRows(prev => prev.map((r, i) => {
      if (i !== rowIdx) return r
      const splits = r.splits.map((p, j) => j === partIdx ? { ...p, ...patch } : p)
      return { ...r, splits }
    }))
  }
  function addSplitPart(rowIdx) {
    setRows(prev => prev.map((r, i) => i === rowIdx ? { ...r, splits: [...r.splits, { amount: 0, category: 'Other' }] } : r))
  }
  function removeSplitPart(rowIdx, partIdx) {
    setRows(prev => prev.map((r, i) => i === rowIdx ? { ...r, splits: r.splits.filter((_, j) => j !== partIdx) } : r))
  }

  async function cancelImport() {
    if (importId) await supabase.from('transaction_imports').delete().eq('id', importId)
    setStep('choose')
    setRows([])
    setImportId(null)
    setError(null)
  }

  const includedRows = rows.filter(r => r.included)
  const invalidSplits = includedRows.filter(r => r.showSplit && r.splits?.length && !splitTotalMatches(r.splits, r.amount))
  const missingDebt = includedRows.filter(r => r.is_debt_payment && !r.debt_id)

  async function commitImport() {
    if (!includedRows.length || invalidSplits.length || missingDebt.length) return
    setCommitting(true)
    try {
      if (accountLabel) { try { localStorage.setItem(LAST, accountLabel) } catch { /* ignore */ } }

      const debtRows = includedRows.filter(r => r.is_debt_payment)
      const spendRows = includedRows.filter(r => !r.is_debt_payment)

      const toInsert = []
      for (const r of spendRows) {
        const splitGroupId = (r.showSplit && r.splits?.length > 1) ? crypto.randomUUID() : null
        const parts = splitGroupId ? r.splits : [{ amount: r.amount, category: r.category }]
        const factor = r.is_shared ? (Number(r.shared_pct) || 100) / 100 : 1
        for (const part of parts) {
          const full = parseFloat(part.amount) || 0
          toInsert.push({
            user_id: userId, name: r.description, amount: Math.round(full * factor * 100) / 100,
            category: part.category, date: r.date,
            import_id: importId, import_hash: splitGroupId ? null : r.source_hash,
            is_transfer: r.is_transfer, is_shared: r.is_shared, shared_note: r.shared_note || null,
            shared_total_amount: r.is_shared ? full : null,
            split_group_id: splitGroupId, account_label: accountLabel || null,
          })
        }
      }

      const { data: committedRows, error: commitErr } = toInsert.length
        ? await supabase.from('variable_expenses').insert(toInsert).select()
        : { data: [] }
      if (commitErr) { setError(`Couldn't finish importing: ${commitErr.message}`); setCommitting(false); return }

      // Each debt payment reduces that debt's balance, same as paying it off
      // manually — never logged as everyday spending. Done one at a time so
      // two payments to the same debt in one import both land correctly.
      const liveDebts = new Map(debts.map(d => [d.id, { ...d }]))
      for (const r of debtRows) {
        const debt = liveDebts.get(r.debt_id)
        if (!debt) continue
        const amount = parseFloat(r.amount) || 0
        try { await onPayDebt(debt, amount, r.date) } catch (e) { setError(`Couldn't finish importing: ${e.message}`); setCommitting(false); return }
        debt.current_balance = Number(debt.current_balance) - Math.min(amount, Number(debt.current_balance))
      }

      await supabase.from('transaction_imports').update({
        status: 'committed', committed_at: new Date().toISOString(),
        account_label: accountLabel || null, date_range_start: dateStart || null, date_range_end: dateEnd || null,
        transaction_count: includedRows.length,
      }).eq('id', importId)
      await supabase.from('pending_transactions').delete().eq('import_id', importId)

      // Remember any category you changed, so the same shop is right next time.
      const learned = {}
      spendRows.filter(r => !r.is_transfer && !r.showSplit && r.category !== r.guessed).forEach(r => { const keyword = merchantKeyword(r.description); if (keyword) learned[keyword] = r.category })
      for (const [keyword, category] of Object.entries(learned)) {
        const had = categoryRules.find(x => x.keyword === keyword)
        await (had?.id ? supabase.from('expense_category_rules').update({ category }).eq('id', had.id) : supabase.from('expense_category_rules').insert({ user_id: userId, keyword, category }))
      }

      setImportedCount(includedRows.length)
      setStep('done')
      onCommitted(committedRows || [])
    } finally {
      setCommitting(false)
    }
  }

  return createPortal(
    <>
      <div style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', background: 'rgba(13,8,5,0.45)', zIndex: 1100, backdropFilter: 'blur(2px)', WebkitBackdropFilter: 'blur(2px)' }} onClick={step === 'review' ? undefined : onClose} />
      <div style={{
        position: 'fixed', top: 0, right: 0, bottom: 0, width: 640, maxWidth: '96vw',
        background: 'var(--card-bg)', borderLeft: '1px solid var(--border)', boxShadow: 'var(--shadow-lg)',
        zIndex: 1200, display: 'flex', flexDirection: 'column', animation: 'slideRight 0.22s ease',
      }}>
        <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
          <h3 style={{ fontSize: 22, letterSpacing: '-.02em' }}>Receipt or bank file</h3>
          <button className="btn-icon" onClick={step === 'review' ? cancelImport : onClose}><X size={16} /></button>
        </div>

        <div style={{ flex: 1, overflow: 'auto', padding: '20px 24px' }}>
          {error && (
            <div className="flex items-center gap-2" style={{ marginBottom: 14, padding: '10px 12px', background: 'color-mix(in srgb, var(--danger) 10%, transparent)', borderRadius: 8, color: 'var(--danger)', fontSize: 15 }}>
              <AlertCircle size={14} style={{ flexShrink: 0 }} /> {error}
            </div>
          )}

          {step === 'choose' && (
            <>
              <h4 style={{ fontSize: 17, fontWeight: 600, marginBottom: 10 }}>Which account is it from?</h4>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                {accounts.map(a => <button key={a.name} type="button" aria-pressed={accountLabel === a.name} className="im-pill" onClick={() => setAccountLabel(a.name)}>{a.name}</button>)}
                {!making && accounts.length > 0 && <button type="button" className="im-pill" onClick={() => setMaking(true)}>Add an account</button>}
              </div>
              {(making || !accounts.length) && (
                <form className="im-new" onSubmit={async e => { e.preventDefault(); const name = fresh.name.trim(); if (!name || accounts.some(a => a.name.toLowerCase() === name.toLowerCase())) return; try { await onAccounts([...accounts, { name, kind: fresh.kind }]); setAccountLabel(name); setMaking(false); setFresh({ name: '', kind: KINDS[0] }) } catch (x) { setError(x.message) } }}>
                  <input aria-label="Account name" placeholder="Name, like Monzo" maxLength={40} value={fresh.name} onChange={e => setFresh({ ...fresh, name: e.target.value })} />
                  <select aria-label="Kind of account" value={fresh.kind} onChange={e => setFresh({ ...fresh, kind: e.target.value })}>{KINDS.map(k => <option key={k}>{k}</option>)}</select>
                  <button className="btn btn-career" style={{ color: '#fff' }} disabled={!fresh.name.trim()}>Save account</button>
                </form>
              )}
              <p style={{ fontSize: 15, color: 'var(--text-2)', margin: '0 0 24px', lineHeight: 1.5 }}>
                You only add each one once. It stops paying off your own card, or moving money between your own accounts, from counting as spending. No account numbers needed.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <button onClick={() => csvFileRef.current?.click()} className="card" style={{ padding: '22px 16px', textAlign: 'center', border: '1px dashed var(--border)' }}>
                  <Upload size={20} style={{ marginBottom: 8, color: 'var(--text-3)' }} />
                  <p style={{ fontSize: 16.5, fontWeight: 600, color: 'var(--text)' }}>Bank file</p>
                  <p style={{ fontSize: 14, color: 'var(--text-3)', marginTop: 2 }}>A CSV from your bank’s app or website</p>
                </button>
                <button onClick={() => imageFileRef.current?.click()} className="card" style={{ padding: '22px 16px', textAlign: 'center', border: '1px dashed var(--border)' }}>
                  <Camera size={20} style={{ marginBottom: 8, color: 'var(--text-3)' }} />
                  <p style={{ fontSize: 16.5, fontWeight: 600, color: 'var(--text)' }}>Photo</p>
                  <p style={{ fontSize: 14, color: 'var(--text-3)', marginTop: 2 }}>A receipt, or a screenshot of your bank app</p>
                </button>
              </div>
              <input ref={csvFileRef} type="file" accept=".csv,text/csv" style={{ display: 'none' }} onChange={e => e.target.files[0] && handleCsvFile(e.target.files[0])} />
              <input ref={imageFileRef} type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={e => e.target.files.length && handleImageFiles(e.target.files)} />

              {onPast && <button type="button" className="im-past" onClick={onPast}>Past uploads</button>}

              {otherPending.length > 0 && (
                <div style={{ marginTop: 22 }}>
                  <p style={{ fontSize: 14, color: 'var(--text-3)', marginBottom: 8 }}>Not finished yet</p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {otherPending.map(imp => (
                      <button key={imp.id} onClick={() => resumeImport(imp)} className="card" style={{ padding: '10px 14px', textAlign: 'left', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: 16 }}>{imp.file_name || imp.source}</span>
                        <span style={{ fontSize: 14, color: 'var(--text-3)' }}>{imp.transaction_count} transaction{imp.transaction_count === 1 ? '' : 's'} → resume</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {step === 'loading' && (
            <p style={{ fontSize: 15.5, color: 'var(--text-3)', textAlign: 'center', padding: '40px 0' }}>Reading transactions…</p>
          )}

          {step === 'review' && (
            <ReviewTable
              rows={rows} fileLabel={fileLabel}
              accountLabel={accountLabel} debts={debts}
              dateStart={dateStart} setDateStart={setDateStart}
              dateEnd={dateEnd} setDateEnd={setDateEnd}
              updateRow={updateRow} toggleSplit={toggleSplit}
              updateSplitPart={updateSplitPart} addSplitPart={addSplitPart} removeSplitPart={removeSplitPart}
            />
          )}

          {step === 'done' && (
            <div style={{ textAlign: 'center', padding: '40px 0' }}>
              <Check size={28} color="var(--success)" style={{ marginBottom: 10 }} />
              <p style={{ fontSize: 14, fontWeight: 600 }}>Imported {importedCount} transaction{importedCount === 1 ? '' : 's'}</p>
              <p style={{ fontSize: 15, color: 'var(--text-3)', marginTop: 4 }}>If something’s wrong, you can undo it from Past uploads.</p>
            </div>
          )}
        </div>

        {step === 'review' && (
          <div style={{ padding: '16px 24px', borderTop: '1px solid var(--border)', flexShrink: 0, display: 'flex', gap: 10 }}>
            <button className="btn btn-ghost" onClick={cancelImport}>Cancel import</button>
            <button
              className="btn btn-career" style={{ color: '#fff', flex: 1, justifyContent: 'center' }}
              disabled={!includedRows.length || invalidSplits.length > 0 || missingDebt.length > 0 || committing}
              onClick={commitImport}
            >
              <Check size={14} /> {committing ? 'Importing…' : missingDebt.length > 0 ? 'Choose which debt for every flagged row' : `Import ${includedRows.length} transaction${includedRows.length === 1 ? '' : 's'}`}
            </button>
          </div>
        )}
        {step === 'done' && (
          <div style={{ padding: '16px 24px', borderTop: '1px solid var(--border)', flexShrink: 0 }}>
            <button className="btn btn-career w-full" style={{ color: '#fff', justifyContent: 'center' }} onClick={onClose}>Done</button>
          </div>
        )}
      </div>
    </>,
    document.body
  )
}

function ReviewTable({ rows, fileLabel, accountLabel, debts, dateStart, setDateStart, dateEnd, setDateEnd, updateRow, toggleSplit, updateSplitPart, addSplitPart, removeSplitPart }) {
  const needsReviewCount = rows.filter(r => r.included && !r.is_transfer && !r.is_debt_payment && r.category === 'Other' && r.duplicate_confidence == null).length
  const uncertainCount = rows.filter(r => r.field_confidence && Object.values(r.field_confidence).some(v => v === 'uncertain')).length

  return (
    <>
      <p style={{ fontSize: 14, color: 'var(--text-3)', marginBottom: 12 }}>
        {fileLabel}, {rows.length} found{accountLabel ? `, from ${accountLabel}` : ''}
      </p>
      <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <div>
          <label style={{ fontSize: 14, color: 'var(--text-3)', display: 'block', marginBottom: 4 }}>From</label>
          <input type="date" value={dateStart} onChange={e => setDateStart(e.target.value)} style={{ fontSize: 15 }} />
        </div>
        <div>
          <label style={{ fontSize: 14, color: 'var(--text-3)', display: 'block', marginBottom: 4 }}>To</label>
          <input type="date" value={dateEnd} onChange={e => setDateEnd(e.target.value)} style={{ fontSize: 15 }} />
        </div>
      </div>

      {(needsReviewCount > 0 || uncertainCount > 0) && (
        <p style={{ fontSize: 15, color: 'var(--warning)', marginBottom: 10 }}>
          {needsReviewCount > 0 && `${needsReviewCount} need a category. `}
          {uncertainCount > 0 && `${uncertainCount} have unclear text — check before importing.`}
        </p>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {rows.map((r, idx) => (
          <ReviewRow
            key={r.id}
            row={r} idx={idx} debts={debts}
            updateRow={updateRow} toggleSplit={toggleSplit}
            updateSplitPart={updateSplitPart} addSplitPart={addSplitPart} removeSplitPart={removeSplitPart}
          />
        ))}
      </div>
    </>
  )
}

function ReviewRow({ row: r, idx, debts, updateRow, toggleSplit, updateSplitPart, addSplitPart, removeSplitPart }) {
  const [expanded, setExpanded] = useState(r.duplicate_confidence != null || r.field_confidence?.date === 'uncertain' || (r.is_debt_payment && !r.debt_id))
  const FIELD_LABELS = { date: 'date', description: 'description', amount: 'amount', direction: 'money in/out' }
  const uncertain = r.field_confidence && Object.entries(r.field_confidence).filter(([, v]) => v === 'uncertain').map(([k]) => FIELD_LABELS[k] || k)

  return (
    <div style={{
      borderRadius: 8, background: 'var(--bg-2)', padding: '10px 12px',
      opacity: r.included ? 1 : 0.5,
      border: r.duplicate_confidence ? '1px solid var(--warning)' : (uncertain?.length ? '1px solid color-mix(in srgb, var(--warning) 50%, transparent)' : '1px solid transparent'),
    }}>
      <div className="flex items-center gap-2 im-row">
        <input type="checkbox" checked={r.included} onChange={e => updateRow(idx, { included: e.target.checked })} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ fontSize: 16, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.description}</p>
          <p style={{ fontSize: 14, color: 'var(--text-3)' }}>
            {r.date ? format(parseISO(r.date), 'EEE d MMM') : 'No date'}
            {uncertain?.length ? `, unclear: ${uncertain.join(', ')}` : ''}
            {r.bill ? `, already in your Bills as ${r.bill}` : ''}
            {r.is_transfer ? ', your own money moving, not counted' : ''}
            {r.is_debt_payment ? `, paying off ${debts.find(d => d.id === r.debt_id)?.name || 'a debt'}` : ''}
            {r.is_shared ? `, your share only — £${((Number(r.amount) || 0) * (Number(r.shared_pct) || 100) / 100).toFixed(2)} of £${Number(r.amount).toFixed(2)}` : ''}
          </p>
        </div>
        <span style={{ fontSize: 15, fontWeight: 500, whiteSpace: 'nowrap' }}>£{Number(r.amount).toFixed(2)}</span>
        {r.is_debt_payment ? (
          <select value={r.debt_id || ''} disabled={!r.included} onChange={e => updateRow(idx, { debt_id: e.target.value || null })} style={{ fontSize: 14, width: 120, flexShrink: 0 }}>
            <option value="">Which debt?</option>
            {debts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        ) : (
          <select value={r.category} disabled={!r.included} onChange={e => updateRow(idx, { category: e.target.value })} style={{ fontSize: 14, width: 120, flexShrink: 0 }}>
            {VARIABLE_CATS.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        )}
        <button className="btn-icon" onClick={() => setExpanded(v => !v)}>{expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</button>
      </div>

      {expanded && (
        <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {r.duplicate_confidence && (
            <div style={{ fontSize: 14.5, color: 'var(--warning)', lineHeight: 1.5 }}>
              {r.duplicate_confidence === 'exact' ? 'Looks like an exact match to' : 'Might be the same as'} an existing transaction
              {r.matchDescription ? ` — "${r.matchDescription}"` : ' already on record'}.
              {' '}This row is unchecked by default — tick "include" above if it's actually a separate transaction.
            </div>
          )}

          <label className="flex items-center gap-2" style={{ fontSize: 15 }}>
            Date <input type="date" value={r.date || ''} onChange={e => e.target.value && updateRow(idx, { date: e.target.value })} style={{ fontSize: 15 }} />
          </label>

          <label className="flex items-center gap-2" style={{ fontSize: 15 }}>
            <input type="checkbox" checked={r.is_transfer} onChange={e => updateRow(idx, { is_transfer: e.target.checked, is_debt_payment: e.target.checked ? false : r.is_debt_payment })} />
            Moving my own money, so don’t count it
          </label>

          {debts.length > 0 && (
            <label className="flex items-center gap-2" style={{ fontSize: 15 }}>
              <input type="checkbox" checked={r.is_debt_payment} onChange={e => updateRow(idx, { is_debt_payment: e.target.checked, is_transfer: e.target.checked ? false : r.is_transfer, debt_id: e.target.checked ? r.debt_id : null })} />
              Paying off a debt, so take it off that balance instead
            </label>
          )}

          <label className="flex items-center gap-2" style={{ fontSize: 15 }}>
            <input type="checkbox" checked={r.is_shared} onChange={e => updateRow(idx, { is_shared: e.target.checked, shared_pct: e.target.checked ? (Number(r.shared_pct) && Number(r.shared_pct) !== 100 ? r.shared_pct : 50) : r.shared_pct })} />
            Shared, or someone’s paying me back
          </label>
          {r.is_shared && (
            <>
              <input placeholder="Note (e.g. split with housemate)" value={r.shared_note || ''} onChange={e => updateRow(idx, { shared_note: e.target.value })} style={{ fontSize: 15 }} />
              <div className="flex gap-2 wrap">
                {[['people', 'Split evenly'], ['amount', 'Enter my share'], ['percent', 'Enter a %']].map(([id, label]) => (
                  <button key={id} type="button" className={`btn btn-xs ${(r.split_mode || 'people') === id ? 'btn-business' : 'btn-ghost'}`} onClick={() => updateRow(idx, { split_mode: id, ...(id === 'people' ? { shared_pct: Math.round((100 / (r.split_people ?? 2)) * 100) / 100 } : {}) })}>{label}</button>
                ))}
              </div>
              {(r.split_mode || 'people') === 'people' && (
                <label className="flex items-center gap-2" style={{ fontSize: 15 }}>
                  Split between
                  <input type="number" min={2} max={20} value={r.split_people ?? 2} onChange={e => {
                    const n = Math.min(20, Math.max(2, Number(e.target.value) || 2))
                    updateRow(idx, { split_people: n, shared_pct: Math.round((100 / n) * 100) / 100 })
                  }} style={{ fontSize: 15, width: 55 }} />
                  people, including you
                </label>
              )}
              {r.split_mode === 'amount' && (
                <label className="flex items-center gap-2" style={{ fontSize: 15 }}>
                  Your share is £
                  <input type="text" inputMode="decimal" value={r.share_amount ?? ''} placeholder={((Number(r.amount) || 0) * (Number(r.shared_pct) || 0) / 100).toFixed(2)} onChange={e => {
                    const val = e.target.value, amt = Math.min(Number(r.amount) || 0, Math.max(0, parseFloat(val) || 0))
                    updateRow(idx, { share_amount: val, shared_pct: r.amount ? Math.round((amt / r.amount) * 10000) / 100 : 0 })
                  }} style={{ fontSize: 15, width: 70 }} />
                  of £{Number(r.amount).toFixed(2)}
                </label>
              )}
              {r.split_mode === 'percent' && (
                <label className="flex items-center gap-2" style={{ fontSize: 15 }}>
                  Your share
                  <input type="number" min={1} max={100} value={r.shared_pct ?? 50} onChange={e => updateRow(idx, { shared_pct: Math.min(100, Math.max(1, Number(e.target.value) || 0)) })} style={{ fontSize: 15, width: 60 }} />
                  %
                </label>
              )}
              <p style={{ fontSize: 14, color: 'var(--text-3)' }}>
                You pay £{((Number(r.amount) || 0) * (Number(r.shared_pct) || 0) / 100).toFixed(2)} of £{Number(r.amount).toFixed(2)}
              </p>
            </>
          )}

          {!r.is_debt_payment && (
            <button className="btn btn-xs btn-ghost" style={{ alignSelf: 'flex-start' }} onClick={() => toggleSplit(idx)}>
              {r.showSplit ? 'Remove split' : 'Split into multiple categories'}
            </button>
          )}
          {r.showSplit && !r.is_debt_payment && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 8, background: 'var(--bg-1)', borderRadius: 6 }}>
              {r.splits.map((p, pi) => (
                <div key={pi} className="flex items-center gap-2">
                  <input type="text" inputMode="decimal" value={p.amount} onChange={e => updateSplitPart(idx, pi, { amount: e.target.value })} style={{ fontSize: 15, width: 70 }} />
                  <select value={p.category} onChange={e => updateSplitPart(idx, pi, { category: e.target.value })} style={{ fontSize: 14, flex: 1 }}>
                    {VARIABLE_CATS.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                  {r.splits.length > 2 && <button className="btn-icon" onClick={() => removeSplitPart(idx, pi)}><Trash2 size={12} /></button>}
                </div>
              ))}
              <button className="btn btn-xs btn-ghost" style={{ alignSelf: 'flex-start' }} onClick={() => addSplitPart(idx)}><Plus size={11} /> Add part</button>
              <p style={{ fontSize: 14, color: !splitTotalMatches(r.splits, r.amount) ? 'var(--danger)' : 'var(--text-3)' }}>
                {r.splits.reduce((s, p) => s + (parseFloat(p.amount) || 0), 0).toFixed(2)} of {Number(r.amount).toFixed(2)}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
