// POST /api/plan: turns a pasted plan (notes, a doc, a spreadsheet) into days, places and stays.
import type { Env } from './ideas'

interface Body { text?: string; destination?: string; start?: string | null; end?: string | null }

export async function plan(request: Request, env: Env): Promise<Response> {
  if (!env.ANTHROPIC_API_KEY) return json({ error: 'not configured' }, 501)
  let b: Body
  try { b = await request.json() } catch { return json({ error: 'bad request' }, 400) }
  const text = String(b.text ?? '').slice(0, 40000)
  if (!text.trim()) return json({ items: [], stays: [] })

  const prompt = `Here is a trip plan someone wrote. The trip is "${String(b.destination ?? '').slice(0, 120)}"${b.start ? `, from ${b.start} to ${b.end || b.start}` : ''}.
Pull out every specific place they might visit (restaurants, sights, activities, tours, games, day trips) and every place they're staying.
For each place give the trip date (YYYY-MM-DD) if the plan ties it to a date or day number that falls in the trip, else null.
Rough times like "morning" become "9:00 AM", "lunch" "12:30 PM", "afternoon" "3:00 PM", "dinner"/"evening" "7:00 PM", "night" "9:30 PM"; otherwise null.
"city" is the city or town the place is in. Skip vague items like "explore" or "free time" unless they name a place.
Reply with JSON only:
{"items":[{"date":null,"time":null,"name":"","city":"","category":"food|activity|sight|nightlife|other","notes":""}],
 "stays":[{"name":"","city":"","check_in":null,"check_out":null,"cost":null}]}

PLAN:
${text}`

  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: env.IDEAS_MODEL || 'claude-haiku-5-5', max_tokens: 6000, messages: [{ role: 'user', content: prompt }] }),
  })
  if (!r.ok) return json({ error: 'upstream ' + r.status }, 502)
  const out = (await r.json()) as { content?: { type: string; text?: string }[] }
  const raw = (out.content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join('')
  const m = raw.match(/\{[\s\S]*\}/)
  try {
    const j = JSON.parse(m ? m[0] : raw) as { items?: unknown[]; stays?: unknown[] }
    const s = (v: unknown, n: number) => (v == null ? null : String(v).slice(0, n))
    const items = (j.items ?? []).slice(0, 150).map((x) => { const i = x as Record<string, unknown>; return { date: s(i.date, 10), time: s(i.time, 12), name: s(i.name, 100) || '', city: s(i.city, 80), category: s(i.category, 12), notes: s(i.notes, 300) } }).filter((i) => i.name)
    const stays = (j.stays ?? []).slice(0, 20).map((x) => { const i = x as Record<string, unknown>; return { name: s(i.name, 100) || '', city: s(i.city, 80), check_in: s(i.check_in, 10), check_out: s(i.check_out, 10), cost: i.cost == null ? null : Number(i.cost) || null } }).filter((i) => i.name)
    return json({ items, stays })
  } catch {
    return json({ error: 'could not read the plan' }, 502)
  }
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })
}
