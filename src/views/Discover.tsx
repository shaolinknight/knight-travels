import { useEffect, useMemo, useState } from 'react'
import { CATS } from '../lib/themes'
import { searchPlaces } from '../lib/geo'
import { useTripCtx, type Idea } from '../lib/tripctx'
import { Icon } from '../components/bits'

type Kind = 'near' | 'daytrips' | 'eats'

function distKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = 6371, dLat = ((b.lat - a.lat) * Math.PI) / 180, dLng = ((b.lng - a.lng) * Math.PI) / 180
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2
  return 2 * r * Math.asin(Math.sqrt(x))
}

export default function Discover() {
  const { data, days, dayIndex, setDayIndex, canEdit, openAdd, setIdeas, ideas, select, theme } = useTripCtx()
  const [kind, setKind] = useState<Kind>('near')
  const [seed, setSeed] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const day = days[Math.min(dayIndex, days.length - 1)]

  const area = useMemo(() => {
    if (kind !== 'near' || !day) return data.trip.destination || ''
    const ps = data.places.filter((p) => p.day === day.date && p.address)
    const hood = [...new Set(ps.map((p) => (p.address || '').split(',')[0].trim()).filter(Boolean))]
    return hood.length ? hood.slice(0, 3).join(', ') : data.trip.destination || ''
  }, [kind, day, data.places, data.trip.destination])

  const planned = useMemo(() => (day ? data.places.filter((p) => p.day === day.date).map((p) => p.name) : []), [day, data.places])
  const cacheKey = `kt-ideas:${data.trip.id}:${kind}:${kind === 'near' ? day?.date : ''}:${seed}`

  useEffect(() => {
    let cancel = false
    async function run() {
      setError(null)
      const cached = localStorage.getItem(cacheKey)
      if (cached) { try { setIdeas(JSON.parse(cached)); return } catch { /* ignore */ } }
      setLoading(true)
      setIdeas([])
      try {
        const r = await fetch('/api/ideas', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ destination: data.trip.destination, kind, area, planned, saved: data.places.map((p) => p.name).slice(0, 40), seed }),
        })
        if (r.status === 501) throw new Error('setup')
        if (!r.ok) throw new Error('The ideas service didn’t answer. Try again in a minute.')
        const j = (await r.json()) as { ideas: Omit<Idea, 'key'>[] }
        let list: Idea[] = (j.ideas || []).slice(0, 8).map((x, i) => ({ ...x, category: (['food', 'activity', 'sight', 'nightlife'].includes(x.category) ? x.category : 'other') as Idea['category'], key: `${seed}-${i}-${x.name}` }))
        if (cancel) return
        setIdeas(list)
        // find each idea on the map
        const center = data.trip.lat != null && data.trip.lng != null ? { lat: data.trip.lat, lng: data.trip.lng } : null
        list = await Promise.all(list.map(async (idea) => {
          try {
            const res = await searchPlaces(`${idea.name} ${kind === 'daytrips' ? '' : data.trip.destination || ''}`.trim(), center ?? undefined)
            const hit = res.find((h) => !center || distKm(center, h) < (kind === 'daytrips' ? 400 : 80))
            return hit ? { ...idea, lat: hit.lat, lng: hit.lng } : idea
          } catch { return idea }
        }))
        if (cancel) return
        setIdeas(list)
        localStorage.setItem(cacheKey, JSON.stringify(list))
      } catch (e) {
        if (!cancel) setError(e instanceof Error ? e.message : String(e))
      } finally {
        if (!cancel) setLoading(false)
      }
    }
    run()
    return () => { cancel = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey])

  const names = new Set(data.places.map((p) => p.name.toLowerCase()))
  const sub = kind === 'near' && day ? `Close to what's on Day ${day.index + 1}${area && area !== data.trip.destination ? ' around ' + area : ''}`
    : kind === 'daytrips' ? `Easy trips out of ${data.trip.destination || 'town'} for a free day`
    : `Places people in ${data.trip.destination || 'town'} keep recommending`
  const loadMsg = kind === 'near' ? `Looking around ${area || 'the area'}…` : kind === 'daytrips' ? 'Checking drive times…' : 'Asking around for the good spots…'

  return (
    <div className="stack enter">
      <div>
        <div className="eyebrow">Picked for your plan</div>
        <h2 className="h1">Discover {data.trip.destination?.split(',')[0] || ''}</h2>
      </div>
      <div className="seg">
        {([['near', 'Near your plan'], ['daytrips', 'Day trips'], ['eats', 'Popular eats']] as [Kind, string][]).map(([k, l]) => (
          <button key={k} className={kind === k ? 'on' : ''} aria-pressed={kind === k} onClick={() => { setKind(k); select(null) }}>{l}</button>
        ))}
      </div>
      {kind === 'near' && days.length > 0 && (
        <div className="chips scroll-x">
          {days.map((d) => <button key={d.date} className={'chip' + (d.index === day?.index ? ' on' : '')} onClick={() => { setDayIndex(d.index); select(null) }}>Day {d.index + 1} · {d.dow}</button>)}
        </div>
      )}
      <div className="row between gap">
        <span className="muted small">{sub}</span>
        <button className="btn pill" disabled={loading} onClick={() => { setSeed((s) => s + 1); select(null) }}><Icon name="refresh" size={15} /> New ideas</button>
      </div>

      {error === 'setup' && (
        <div className="card pad stack-sm">
          <div className="b">Ideas aren't switched on yet</div>
          <div className="muted small">Add a Claude API key to the site's settings in Cloudflare (named ANTHROPIC_API_KEY) and this tab will start suggesting places based on your plan.</div>
        </div>
      )}
      {error && error !== 'setup' && <div className="card pad muted">{error}</div>}

      {loading && ideas.length === 0 && (
        <div className="stack-sm">
          <div className="small b pulse" style={{ color: theme.accent }}>{loadMsg}</div>
          <div className="shim" /><div className="shim" /><div className="shim" />
        </div>
      )}

      <div className="grid-cards">
        {ideas.map((idea) => {
          const added = names.has(idea.name.toLowerCase())
          return (
            <div className="card pad stack-sm idea" key={idea.key}>
              <div className="row between gap">
                <span className="tag">{idea.tag || 'Idea'}</span>
                <span className="muted small">{idea.area}</span>
              </div>
              <button className="plain left" onClick={() => idea.lat != null && select('idea:' + idea.key, { showMap: true })}>
                <span className="row gap"><span className="dot" style={{ background: CATS[idea.category].color }} /><span className="b big-text">{idea.name}</span></span>
                <span className="muted small block" style={{ marginTop: 4 }}>{idea.why}</span>
              </button>
              {added ? <span className="muted small b">In your plan</span> : canEdit && (
                <div className="row gap">
                  <button className="btn primary grow" onClick={() => openAdd({ prefill: idea, day: kind === 'near' && day ? day.date : null })}><Icon name="plus" size={16} /> Add</button>
                </div>
              )}
            </div>
          )
        })}
      </div>
      {!loading && !error && ideas.length > 0 && <div className="muted small">Ideas are written by AI from public info. Check hours before you go.</div>}
    </div>
  )
}
