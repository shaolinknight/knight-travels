// POST /api/ideas: suggests places with Claude.
// Needs the ANTHROPIC_API_KEY secret on the Worker (Settings > Variables and Secrets).

export interface Env { ANTHROPIC_API_KEY?: string; IDEAS_MODEL?: string; ASSETS: { fetch: (r: Request) => Promise<Response> } }
interface Body { destination?: string; kind?: 'near' | 'daytrips' | 'eats'; area?: string; planned?: string[]; saved?: string[]; seed?: number }

const clip = (s: unknown, n: number) => String(s ?? '').slice(0, n)

export async function ideas(request: Request, env: Env): Promise<Response> {
  if (!env.ANTHROPIC_API_KEY) return json({ error: 'not configured' }, 501)
  let b: Body
  try { b = await request.json() } catch { return json({ error: 'bad request' }, 400) }

  const dest = clip(b.destination, 120)
  if (!dest) return json({ ideas: [] })
  const kind = b.kind === 'daytrips' || b.kind === 'eats' ? b.kind : 'near'
  const area = clip(b.area, 160)
  const planned = (b.planned ?? []).slice(0, 15).map((x) => clip(x, 80))
  const saved = (b.saved ?? []).slice(0, 40).map((x) => clip(x, 80))

  const ask = kind === 'daytrips'
    ? `Suggest 6 day trips from ${dest} a group of friends could do in one day. "area" = rough travel time and mode (e.g. "45 min by train").`
    : kind === 'eats'
      ? `Suggest 8 well-loved places to eat or drink in ${dest} that locals and visitors keep recommending. Mix price levels and styles. "area" = neighborhood.`
      : `A group is spending a day in ${dest}${area ? ` around ${area}` : ''}${planned.length ? `, with these stops planned: ${planned.join('; ')}` : ''}. Suggest 6 places nearby that fit the day: a couple of food spots and a few things to see or do. "area" = neighborhood.`

  const prompt = `${ask}
Skip anything already on their list: ${saved.join('; ') || 'none'}.
Only suggest real places that exist and are well known. Variation seed: ${b.seed ?? 0}.
Reply with JSON only, no prose: {"ideas":[{"name":"...","area":"...","category":"food|activity|sight|nightlife","why":"one short sentence, under 14 words","tag":"Popular|Local favorite|Hidden gem|Day trip"}]}`

  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: env.IDEAS_MODEL || 'claude-haiku-5-5', max_tokens: 1200, messages: [{ role: 'user', content: prompt }] }),
  })
  if (!r.ok) return json({ error: 'upstream ' + r.status }, 502)
  const out = (await r.json()) as { content?: { type: string; text?: string }[] }
  const text = (out.content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join('')
  const m = text.match(/\{[\s\S]*\}/)
  try {
    const parsed = JSON.parse(m ? m[0] : text) as { ideas?: unknown[] }
    const ideas = (parsed.ideas ?? []).slice(0, 8).map((x) => {
      const i = x as Record<string, unknown>
      return { name: clip(i.name, 80), area: clip(i.area, 60), category: clip(i.category, 12), why: clip(i.why, 140), tag: clip(i.tag, 20) }
    }).filter((i) => i.name)
    return json({ ideas }, 200, { 'cache-control': 'private, max-age=600' })
  } catch {
    return json({ error: 'could not read ideas' }, 502)
  }
}

function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...headers } })
}
