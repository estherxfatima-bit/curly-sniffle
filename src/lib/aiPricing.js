// Approximate per-token pricing for the Claude models used in this app.
// Prices are USD per token, derived from Anthropic's published per-million-token rates.
export const MODEL = 'claude-sonnet-5-6' // the server decides (api/_lib/askClaude.js); this is for the sums
const PRICING = {
  'claude-sonnet-5-6': { input: 2 / 1_000_000, output: 10 / 1_000_000 },
  'claude-opus-4-8': { input: 5 / 1_000_000, output: 25 / 1_000_000 }, // until December 2026
}

const DEFAULT_PRICING = PRICING[MODEL]

export function estimateCost(model, inputTokens, outputTokens) {
  if (!inputTokens && !outputTokens) return null
  const rates = PRICING[model] || DEFAULT_PRICING
  return (inputTokens || 0) * rates.input + (outputTokens || 0) * rates.output
}
