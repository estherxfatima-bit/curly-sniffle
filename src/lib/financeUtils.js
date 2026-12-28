// Shared finance helpers — categories, colours, monthly conversion, budget status
import { differenceInCalendarDays, parseISO } from 'date-fns'

export const VARIABLE_CATS = ['Groceries', 'Household', 'Eating out', 'Takeaway', 'Travel', 'Outings', 'Shopping', 'Business', 'Personal Care', 'Other']

// Legacy 'Food' category — kept so old expenses aren't lost; maps to Groceries in the UI where needed
export const CAT_LEGACY_MAP = { Food: 'Groceries' }

export const CAT_COLORS = {
  Groceries: 'var(--wellness)',
  'Eating out': '#e8843a',
  Takeaway: '#d4622a',
  Food: 'var(--wellness)', // legacy
  Travel: 'var(--career)',
  Outings: 'var(--creative)',
  Shopping: 'var(--personal)',
  Business: 'var(--finance)',
  'Personal Care': '#8a5cd4',
  Household: '#4f7f8c',
  Other: 'var(--text-3)',
}

export const CAT_EMOJI = {
  Groceries: '🛒',
  'Eating out': '🍽️',
  Takeaway: '🥡',
  Food: '🍔', // legacy
  Travel: '🚆',
  Outings: '🎉',
  Shopping: '🛍️',
  Business: '💼',
  'Personal Care': '💆',
  Household: '🧺',
  Other: '📦',
}

// Filters free-typed input down to a valid decimal amount (digits + one '.').
// Used instead of type="number" since some mobile keyboards (depending on
// locale/inputMode support) won't let you type a decimal point into a
// number input, making amount fields appear broken.
export function sanitizeAmountInput(value) {
  let v = value.replace(/[^0-9.]/g, '')
  const dot = v.indexOf('.')
  if (dot !== -1) v = v.slice(0, dot + 1) + v.slice(dot + 1).replace(/\./g, '')
  return v
}

export function toMonthly(amount, frequency) {
  if (frequency === 'monthly')  return amount
  if (frequency === 'weekly')   return amount * 52 / 12
  if (frequency === 'annual')   return amount / 12
  if (frequency === 'one-off')  return 0
  return amount
}

// Colour for a budget ring based on percentage spent: green <80%, amber 80-100%, red >100%
export function budgetColor(pct) {
  if (pct > 100) return 'var(--danger)'
  if (pct >= 80)  return 'var(--warning)'
  return 'var(--success)'
}

const DISMISS_KEY = 'financeReminderDismissed'

// Number of days since the most recent variable expense, or null if there's no history.
export function daysSinceLastExpense(variable) {
  if (!variable || variable.length === 0) return null
  const latest = variable.reduce((max, v) => v.date > max ? v.date : max, variable[0].date)
  return differenceInCalendarDays(new Date(), parseISO(latest))
}

// Returns the number of days since the last logged expense if it's been 2+
// days (or there's no expense at all, returning 'a while'), otherwise false.
export function shouldShowSpendingReminder(variable) {
  if (!variable || variable.length === 0) return 'a while'
  const days = daysSinceLastExpense(variable)
  return days >= 2 ? days : false
}

export function isReminderDismissedToday() {
  try {
    return localStorage.getItem(DISMISS_KEY) === new Date().toISOString().slice(0, 10)
  } catch {
    return false
  }
}

export function dismissReminderToday() {
  try { localStorage.setItem(DISMISS_KEY, new Date().toISOString().slice(0, 10)) } catch { /* ignore */ }
}

// ── Bank statement import ─────────────────────────────────────────
// Parses a CSV export from a UK bank (Monzo, Starling, Natwest, Lloyds,
// Barclays and similar all use some variant of Date/Description/Amount or
// Date/Description/Debit/Credit) into a flat list of candidate transactions.
// Column names and formats vary by bank, so this detects columns by header
// keyword rather than fixed position, and tries a few date formats.

const HEADER_KEYWORDS = {
  date: ['transaction date', 'posting date', 'date'],
  description: ['description', 'counter party', 'merchant', 'name', 'narrative', 'details', 'reference'],
  amount: ['amount (gbp)', 'amount', 'value'],
  debit: ['debit amount', 'money out', 'paid out', 'debit', 'withdrawal'],
  credit: ['credit amount', 'money in', 'paid in', 'credit', 'deposit'],
}

function splitCsvLine(line) {
  const cells = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { cur += '"'; i++ }
      else inQuotes = !inQuotes
    } else if (ch === ',' && !inQuotes) {
      cells.push(cur); cur = ''
    } else {
      cur += ch
    }
  }
  cells.push(cur)
  return cells.map(c => c.trim())
}

function findColumn(headers, keywords) {
  const lower = headers.map(h => h.toLowerCase().trim())
  for (const kw of keywords) {
    const idx = lower.findIndex(h => h === kw)
    if (idx !== -1) return idx
  }
  for (const kw of keywords) {
    const idx = lower.findIndex(h => h.includes(kw))
    if (idx !== -1) return idx
  }
  return -1
}

const DATE_FORMATS = [
  /^(\d{4})-(\d{2})-(\d{2})$/,                 // yyyy-MM-dd
  /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/,           // dd/MM/yyyy (UK)
  /^(\d{1,2})-(\d{1,2})-(\d{4})$/,             // dd-MM-yyyy
]

function parseStatementDate(raw) {
  const s = (raw || '').trim()
  let m = s.match(DATE_FORMATS[0])
  if (m) return `${m[1]}-${m[2]}-${m[3]}`
  m = s.match(DATE_FORMATS[1]) || s.match(DATE_FORMATS[2])
  if (m) {
    const [, dd, mm, yyyy] = m
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`
  }
  return null
}

function parseMoney(raw) {
  if (raw == null || raw === '') return null
  const cleaned = String(raw).replace(/[£$,\s]/g, '')
  if (cleaned === '' || cleaned === '-') return null
  const n = parseFloat(cleaned)
  return Number.isNaN(n) ? null : n
}

// Returns { transactions, error }. Each transaction:
// { date, description, amount (always positive), isExpense, included }
export function parseStatementCSV(text) {
  const lines = text.split(/\r?\n/).filter(l => l.trim() !== '')
  if (lines.length < 2) return { transactions: [], error: 'No transactions found in this file.' }

  const headers = splitCsvLine(lines[0])
  const col = {
    date: findColumn(headers, HEADER_KEYWORDS.date),
    description: findColumn(headers, HEADER_KEYWORDS.description),
    amount: findColumn(headers, HEADER_KEYWORDS.amount),
    debit: findColumn(headers, HEADER_KEYWORDS.debit),
    credit: findColumn(headers, HEADER_KEYWORDS.credit),
  }
  if (col.date === -1 || col.description === -1 || (col.amount === -1 && col.debit === -1)) {
    return { transactions: [], error: "Couldn't recognise the columns in this file — expected a Date, Description and Amount (or Debit/Credit) column." }
  }

  const transactions = []
  for (let i = 1; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i])
    const date = parseStatementDate(cells[col.date])
    const description = (cells[col.description] || '').trim()
    if (!date || !description) continue

    let amount = null
    let isExpense = true
    if (col.debit !== -1 || col.credit !== -1) {
      const debit = col.debit !== -1 ? parseMoney(cells[col.debit]) : null
      const credit = col.credit !== -1 ? parseMoney(cells[col.credit]) : null
      if (debit != null && debit > 0) { amount = debit; isExpense = true }
      else if (credit != null && credit > 0) { amount = credit; isExpense = false }
    } else {
      const raw = parseMoney(cells[col.amount])
      if (raw != null) { amount = Math.abs(raw); isExpense = raw < 0 }
    }
    if (amount == null || amount <= 0) continue

    transactions.push({ date, description, amount, isExpense, included: isExpense })
  }
  if (transactions.length === 0) return { transactions: [], error: "No valid transaction rows found — check this is a transaction export, not a balance summary." }
  return { transactions, error: null }
}

// A stable fingerprint for a transaction, used to skip re-importing the same
// line from an overlapping statement export.
export function statementTxnHash(date, amount, description) {
  return `${date}|${amount.toFixed(2)}|${description.toLowerCase().trim().slice(0, 60)}`
}

// Normalizes a raw statement description into a merchant keyword: strips
// reference numbers / dates, uppercases, and keeps the first couple of
// meaningful words — e.g. "TESCO STORES 3297 LONDON GB" -> "TESCO STORES".
export function merchantKeyword(description) {
  const words = description
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 3 && !/^\d+$/.test(w))
  return words.slice(0, 2).join(' ')
}

// Looks for a learned rule whose keyword appears in this description.
// `rules` is [{ keyword, category }].
export function matchCategoryRule(description, rules) {
  if (!rules?.length) return null
  const haystack = description.toUpperCase()
  const hit = rules.find(r => r.keyword && haystack.includes(r.keyword))
  return hit ? hit.category : null
}

// ── Duplicate detection ───────────────────────────────────────────
// Statement/screenshot imports are checked against the user's full
// transaction history and anything else already staged for review, not
// just an exact hash — a screenshot of the same purchase a bank statement
// already recorded won't share a byte-identical description, but it will
// share the date and amount. Flags are shown to the user, never used to
// silently drop a row.

function daysBetween(a, b) {
  return Math.abs((new Date(a) - new Date(b)) / 86400000)
}

function sameAmount(a, b) {
  return Math.abs(a - b) < 0.005
}

function descriptionsOverlap(a, b) {
  const wa = merchantKeyword(a)
  const wb = merchantKeyword(b)
  if (!wa || !wb) return false
  return wa === wb || a.toUpperCase().includes(wb) || b.toUpperCase().includes(wa)
}

// candidate: { date, description, amount }. existing/pending: arrays of the
// same shape plus an `id`. Returns { confidence: 'exact'|'likely'|null, match }.
export function findDuplicateMatch(candidate, existing, pending) {
  const pool = [...(existing || []), ...(pending || [])]
  for (const row of pool) {
    if (!sameAmount(row.amount, candidate.amount)) continue
    const sameDay = row.date === candidate.date
    const closeDay = daysBetween(row.date, candidate.date) <= 1
    const overlap = descriptionsOverlap(row.description || row.name || '', candidate.description)
    if (sameDay && overlap) return { confidence: 'exact', match: row }
    if ((closeDay && overlap) || (sameDay && !overlap)) return { confidence: 'likely', match: row }
  }
  return { confidence: null, match: null }
}

// A row counts as real spending only once it's confirmed not to be a
// transfer (pot top-up, account-to-account move) — used everywhere spend
// totals are calculated so transfers can never be double-counted as spend.
export function isSpendableExpense(v) {
  return !v.is_transfer
}

// Validates that a transaction's split parts add up to the original amount
// (within rounding), so a split can't silently lose or invent money.
export function splitTotalMatches(splits, total) {
  if (!splits?.length) return false
  const sum = splits.reduce((s, p) => s + (parseFloat(p.amount) || 0), 0)
  return Math.abs(sum - total) < 0.01
}
