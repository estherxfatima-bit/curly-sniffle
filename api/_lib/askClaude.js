// The one place that talks to Claude, so the model is only ever chosen here.
// src/lib/aiPricing.js holds its price: change both together.
export const MODEL = 'claude-sonnet-5-6'
// This model always thinks a little first, and that counts towards the limit.
// Room for it costs nothing unless it's used.
const ROOM = 4000

export function sayWhy(status, message = '') {
  if (/credit balance is too low/i.test(message)) return 'Life OS has run out of AI credit. Top it up at platform.claude.com, under Billing, then try again.'
  if (status === 401 || status === 403) return 'The Claude key isn’t working. Check it in Vercel.'
  if (status === 429) return 'Too many requests at once. Wait a minute and try again.'
  if (status >= 500) return 'Claude is busy right now. Try again in a minute.'
  return message || 'That didn’t work. Try again.'
}

// Answers { status, data } with only the words in data.content, never the thinking.
export async function askClaude({ max_tokens, system, messages, effort = 'low' }) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.CLAUDE_API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: MODEL, max_tokens: Number(max_tokens) + ROOM, output_config: { effort }, system: system || undefined, messages }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) { console.error('[claude]', res.status, data.error?.message); return { status: res.status, error: sayWhy(res.status, data.error?.message) } }
  const text = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('')
  if (!text.trim()) return { status: 502, error: data.stop_reason === 'refusal' ? 'Claude wouldn’t answer that one. Try wording it differently.' : 'Nothing came back. Try again.' }
  return { status: 200, data: { ...data, content: [{ type: 'text', text }] } }
}
