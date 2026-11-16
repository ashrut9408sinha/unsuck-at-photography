// Gemini list prices, USD per 1M tokens (input, output incl. thinking), AI Studio pricing page Nov 2026.
// Date-aware because several change soon. Everything computed from this is an ESTIMATE; the real balance is in AI Studio.
const INR_PER_USD = 88;

type Price = { in: number; out: number };
const TABLE: Record<string, Array<{ from: string; p: Price }>> = {
  'gemini-4-argon': [{ from: '2000-01-01', p: { in: 2.0, out: 10.0 } }, { from: '2026-12-01', p: { in: 4.0, out: 20.0 } }],
  'gemini-4-hydrogen': [{ from: '2000-01-01', p: { in: 1.5, out: 7.5 } }],
  'gemini-3.1-pro-preview': [{ from: '2000-01-01', p: { in: 2.0, out: 12.0 } }],
  'gemini-3.8-flash': [{ from: '2000-01-01', p: { in: 0.75, out: 3.75 } }, { from: '2027-01-01', p: { in: 1.5, out: 7.5 } }],
  'gemini-3.5-flash-lite': [{ from: '2000-01-01', p: { in: 0.3, out: 2.5 } }],
  'gemini-3.1-flash-lite': [{ from: '2000-01-01', p: { in: 0.25, out: 1.5 } }],
  'gemini-3-flash-preview': [{ from: '2000-01-01', p: { in: 0.5, out: 3.0 } }],
  'gemini-2.5-flash': [{ from: '2000-01-01', p: { in: 0.3, out: 2.5 } }],
  'gemini-2.5-pro': [{ from: '2000-01-01', p: { in: 1.25, out: 10.0 } }],
};

export function priceFor(model: string, at = new Date()): Price | null {
  const rows = TABLE[model]; if (!rows) return null;
  const day = at.toISOString().slice(0, 10);
  return [...rows].reverse().find(r => r.from <= day)?.p ?? null;
}

export function estimateInr(model: string, tokensIn: number, tokensOut: number, at = new Date()): number | null {
  const p = priceFor(model, at); if (!p) return null;
  return Math.round(((tokensIn * p.in + tokensOut * p.out) / 1e6) * INR_PER_USD * 10000) / 10000;
}
