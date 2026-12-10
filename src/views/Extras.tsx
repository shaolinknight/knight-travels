import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useTripCtx, type View } from '../lib/tripctx'
import { THEMES, guessVibe } from '../lib/themes'
import { regionName, resolvePlace, searchPlaces } from '../lib/geo'
import type { SearchResult, Vibe } from '../lib/types'
import { errText, useToast } from '../lib/ui'
import { Empty, Icon, Illo } from '../components/bits'

// ---------------- Polls ----------------
export function Polls() {
  const { data, canEdit, userId, refresh } = useTripCtx()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [opts, setOpts] = useState(['Yes', 'No'])

  async function vote(pollId: string, optionId: string, mine: string | undefined) {
    const res = mine === optionId
      ? await supabase.from('poll_votes').delete().eq('poll_id', pollId).eq('user_id', userId)
      : await supabase.from('poll_votes').upsert({ poll_id: pollId, option_id: optionId, trip_id: data.trip.id, user_id: userId })
    if (res.error) toast(errText(res.error)); else refresh()
  }
  async function create() {
    const labels = opts.map((o) => o.trim()).filter(Boolean)
    if (!q.trim() || labels.length < 2) { toast('Add a question and at least two choices'); return }
    const { data: p, error } = await supabase.from('polls').insert({ trip_id: data.trip.id, question: q.trim() }).select('id').single()
    if (error) { toast(errText(error)); return }
    await supabase.from('poll_options').insert(labels.map((label, i) => ({ poll_id: p.id, trip_id: data.trip.id, label, sort: i })))
    setQ(''); setOpts(['Yes', 'No']); toast('Poll sent to the group'); refresh()
  }
  async function remove(id: string) { if (window.confirm('Delete this poll?')) { await supabase.from('polls').delete().eq('id', id); refresh() } }

  return (
    <div className="stack enter">
      <h2 className="h1">Polls</h2>
      {data.polls.length === 0 && <Empty>No polls yet. Ask the group something.</Empty>}
      {data.polls.map((p) => {
        const options = data.options.filter((o) => o.poll_id === p.id)
        const votes = data.pollVotes.filter((v) => v.poll_id === p.id)
        const mine = votes.find((v) => v.user_id === userId)?.option_id
        return (
          <div className="card pad stack-sm" key={p.id}>
            <div className="row between top gap"><div className="b big-text">{p.question}</div>{canEdit && <button className="icon-btn sm" aria-label="Delete poll" onClick={() => remove(p.id)}><Icon name="trash" size={15} /></button>}</div>
            <div className="muted small">{votes.length} {votes.length === 1 ? 'vote' : 'votes'}{mine ? ' · you voted' : ' · tap to vote'}</div>
            {options.map((o) => {
              const n = votes.filter((v) => v.option_id === o.id).length
              const pct = votes.length ? Math.round((n / votes.length) * 100) : 0
              return (
                <button key={o.id} className={'poll-opt' + (mine === o.id ? ' mine' : '')} aria-pressed={mine === o.id} onClick={() => vote(p.id, o.id, mine)}>
                  <span className="poll-fill" style={{ width: pct + '%' }} />
                  <span className="rel">{o.label}</span><span className="rel small b">{n}</span>
                </button>
              )
            })}
          </div>
        )
      })}
      {canEdit && (
        <div className="card pad stack-sm">
          <div className="b">Ask the group</div>
          <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Rent a boat on Saturday?" aria-label="Question" />
          {opts.map((o, i) => (
            <div className="row gap" key={i}>
              <input className="input grow" value={o} onChange={(e) => setOpts(opts.map((x, j) => (j === i ? e.target.value : x)))} aria-label={`Choice ${i + 1}`} />
              {opts.length > 2 && <button className="icon-btn sm" aria-label="Remove choice" onClick={() => setOpts(opts.filter((_, j) => j !== i))}><Icon name="close" size={14} /></button>}
            </div>
          ))}
          {opts.length < 6 && <button className="link-btn left" onClick={() => setOpts([...opts, ''])}>+ Add a choice</button>}
          <button className="btn primary big" onClick={create}>Post poll</button>
        </div>
      )}
    </div>
  )
}

// ---------------- Lists ----------------
export function Lists() {
  const { data, canEdit, refresh } = useTripCtx()
  const toast = useToast()
  const [tab, setTab] = useState<'packing' | 'todo'>('packing')
  const [text, setText] = useState('')
  const items = data.items.filter((i) => i.list === tab)
  const name = (id: string | null) => (id ? data.guests.find((g) => g.id === id)?.name ?? 'Someone' : 'Everyone')

  async function add() {
    if (!text.trim()) return
    const { error } = await supabase.from('list_items').insert({ trip_id: data.trip.id, list: tab, text: text.trim() })
    if (error) toast(errText(error)); else { setText(''); refresh() }
  }
  async function toggle(id: string) { const { error } = await supabase.rpc('toggle_item', { p_id: id }); if (error) toast(errText(error)); else refresh() }
  async function cycle(id: string, cur: string | null) {
    const order = [null, ...data.guests.map((g) => g.id)]
    const next = order[(order.indexOf(cur) + 1) % order.length]
    await supabase.from('list_items').update({ assignee: next }).eq('id', id); refresh()
  }
  async function remove(id: string) { await supabase.from('list_items').delete().eq('id', id); refresh() }

  return (
    <div className="stack enter">
      <h2 className="h1">Packing &amp; to-dos</h2>
      <div className="seg two">
        <button className={tab === 'packing' ? 'on' : ''} onClick={() => setTab('packing')}>Packing</button>
        <button className={tab === 'todo' ? 'on' : ''} onClick={() => setTab('todo')}>To-dos</button>
      </div>
      {items.length === 0 && <Empty>{tab === 'packing' ? 'Nothing on the packing list yet.' : 'No to-dos yet.'}</Empty>}
      {items.map((it) => (
        <div className="check-row" key={it.id}>
          <button className="check-btn" aria-pressed={it.done} aria-label={it.done ? 'Mark not done' : 'Mark done'} onClick={() => toggle(it.id)}>
            <span className={'box' + (it.done ? ' done' : '')}><Icon name="check" size={14} stroke={3} /></span>
          </button>
          <span className={'grow' + (it.done ? ' done-text' : '')}>{it.text}</span>
          <button className="who" disabled={!canEdit} onClick={() => cycle(it.id, it.assignee)} aria-label="Assign to someone">{name(it.assignee)}</button>
          {canEdit && <button className="icon-btn sm" aria-label="Delete" onClick={() => remove(it.id)}><Icon name="close" size={14} /></button>}
        </div>
      ))}
      {canEdit && (
        <form className="row gap" onSubmit={(e) => { e.preventDefault(); add() }}>
          <input className="input grow" value={text} onChange={(e) => setText(e.target.value)} placeholder={tab === 'packing' ? 'Add something to pack' : 'Add a to-do'} aria-label="New item" enterKeyHint="done" />
          <button className="btn primary" type="submit">Add</button>
        </form>
      )}
      {canEdit && <div className="muted small">Tap a name to hand the item to someone else.</div>}
    </div>
  )
}

// ---------------- More (phone) ----------------
export function More() {
  const { data, go, theme } = useTripCtx()
  const tiles: { v: View; label: string; sub: string; icon: string }[] = [
    { v: 'places', label: 'Wishlist', sub: `${data.places.filter((p) => !p.day).length} places not on a day yet`, icon: 'places' },
    { v: 'travel', label: 'Stays & flights', sub: `${data.stays.length} ${data.stays.length === 1 ? 'stay' : 'stays'} · ${data.flights.length} ${data.flights.length === 1 ? 'flight' : 'flights'}`, icon: 'plane' },
    { v: 'budget', label: 'Budget', sub: 'Cost per person, spending, who owes whom', icon: 'budget' },
    { v: 'polls', label: 'Polls', sub: `${data.polls.length} questions`, icon: 'polls' },
    { v: 'lists', label: 'Packing & to-dos', sub: `${data.items.filter((i) => !i.done).length} things left`, icon: 'lists' },
    { v: 'settings', label: 'Trip settings', sub: 'Dates, look & feel, invites', icon: 'settings' },
  ]
  return (
    <div className="stack enter">
      <h2 className="h1">More</h2>
      <div className="tiles">
        {tiles.map((t) => (
          <button className="tile" key={t.v} onClick={() => go(t.v)}>
            <Icon name={t.icon} size={22} style={{ color: theme.accent }} />
            <span className="b big-text">{t.label}</span>
            <span className="muted small">{t.sub}</span>
          </button>
        ))}
      </div>
      <div className="soon">
        <span className="eyebrow">Coming later</span>
        <span className="b">Trip website</span>
        <span className="muted small">AI pulls the plan, stays and local tips into a mini site you can text to the group.</span>
      </div>
    </div>
  )
}

// ---------------- Settings ----------------
export function Settings({ onDeleted }: { onDeleted: () => void }) {
  const { data, canEdit, isOwner, refresh } = useTripCtx()
  const toast = useToast()
  const t = data.trip
  const [name, setName] = useState(t.name)
  const [dest, setDest] = useState(t.destination || '')
  const [loc, setLoc] = useState<{ lat: number | null; lng: number | null }>({ lat: t.lat, lng: t.lng })
  const [start, setStart] = useState(t.start_date || '')
  const [end, setEnd] = useState(t.end_date || '')
  const [vibe, setVibe] = useState<Vibe>(t.vibe)
  const [results, setResults] = useState<SearchResult[]>([])
  const [typing, setTyping] = useState(false)
  const [regions, setRegions] = useState<string[]>(t.region_codes ?? [])
  const [cq, setCq] = useState('')
  const [cres, setCres] = useState<SearchResult[]>([])
  useEffect(() => {
    if (cq.trim().length < 2) { setCres([]); return }
    const ctl = new AbortController()
    const tm = window.setTimeout(() => searchPlaces(cq, { cities: true, signal: ctl.signal }).then(setCres).catch(() => {}), 300)
    return () => { ctl.abort(); window.clearTimeout(tm) }
  }, [cq])

  useEffect(() => {
    if (!typing || dest.trim().length < 3) { setResults([]); return }
    const ctl = new AbortController()
    const tm = window.setTimeout(() => searchPlaces(dest, { cities: true, signal: ctl.signal }).then(setResults).catch(() => {}), 300)
    return () => { ctl.abort(); window.clearTimeout(tm) }
  }, [dest, typing])

  if (!canEdit) return <div className="stack enter"><h2 className="h1">Trip settings</h2><Empty>Only people who can edit can change the trip settings.</Empty></div>

  async function save() {
    if (end && start && end < start) { toast('The end date is before the start'); return }
    const { error } = await supabase.from('trips').update({ name: name.trim() || t.name, destination: dest.trim() || null, lat: loc.lat, lng: loc.lng, start_date: start || null, end_date: end || start || null, vibe, region_codes: regions }).eq('id', t.id)
    if (error) toast(errText(error)); else { toast('Trip saved'); refresh() }
  }
  async function del() {
    if (!window.confirm(`Delete ${t.name} for everyone? This can't be undone.`)) return
    const { error } = await supabase.from('trips').delete().eq('id', t.id)
    if (error) toast(errText(error)); else onDeleted()
  }

  return (
    <div className="stack enter">
      <h2 className="h1">Trip settings</h2>
      <label className="field"><span className="label">Trip name</span><input value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="field"><span className="label">Destination</span><input value={dest} onChange={(e) => { setDest(e.target.value); setTyping(true) }} /></label>
      {results.length > 0 && (
        <div className="results">
          {results.slice(0, 5).map((r) => (
            <button key={r.key} className="result" onClick={async () => { setTyping(false); setResults([]); const d = await resolvePlace(r).catch(() => r); const label = [r.name, r.address.split(',').pop()?.trim()].filter((x, i, a) => x && a.indexOf(x) === i).join(', '); setDest(label); if (!Number.isNaN(d.lat)) setLoc({ lat: d.lat, lng: d.lng }); if (d.countryCode) setRegions((x) => [d.countryCode as string, ...x.filter((c) => c !== d.countryCode)]); setVibe(guessVibe(label)) }}>
              <Icon name="pin" size={16} /><span className="grow"><span className="b">{r.name}</span><span className="muted small block">{r.address}</span></span>
            </button>
          ))}
        </div>
      )}
      <div className="label">Countries searches stick to</div>
      <div className="muted small">When anyone adds a place, results come from these countries first.</div>
      <div className="chips wrap">
        {regions.map((c) => <button key={c} className="chip on" aria-label={`Remove ${regionName(c)}`} onClick={() => setRegions(regions.filter((x) => x !== c))}>{regionName(c)} <Icon name="close" size={14} /></button>)}
        {!regions.length && <span className="muted small">Anywhere</span>}
      </div>
      <label className="search-field"><Icon name="search" size={18} /><input value={cq} onChange={(e) => setCq(e.target.value)} placeholder="Add a country, e.g. Portugal" aria-label="Add a country" /></label>
      {cres.length > 0 && (
        <div className="results">
          {cres.slice(0, 5).map((r) => (
            <button key={r.key} className="result" onClick={async () => { setCq(''); setCres([]); const d = await resolvePlace(r).catch(() => r); if (d.countryCode && !regions.includes(d.countryCode)) setRegions([...regions, d.countryCode]) }}>
              <Icon name="plus" size={16} /><span className="grow"><span className="b">{r.name}</span><span className="muted small block">{r.address}</span></span>
            </button>
          ))}
        </div>
      )}
      <div className="row gap">
        <label className="field grow"><span className="label">Starts</span><input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></label>
        <label className="field grow"><span className="label">Ends</span><input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} /></label>
      </div>
      <div className="label">Look &amp; feel</div>
      <div className="vibes">
        {(Object.keys(THEMES) as Vibe[]).map((k) => (
          <button key={k} className={'vibe' + (vibe === k ? ' on' : '')} aria-pressed={vibe === k} onClick={() => setVibe(k)} style={{ background: THEMES[k].bg, color: THEMES[k].ink, borderColor: vibe === k ? THEMES[k].accent : THEMES[k].line }}>
            <Illo theme={THEMES[k]} height={34} />
            <span className="b" style={{ fontFamily: `${THEMES[k].font}, Inter, sans-serif` }}>{THEMES[k].label}</span>
          </button>
        ))}
      </div>
      <button className="btn primary big" onClick={save}>Save</button>
      {isOwner && <button className="btn danger-ghost" onClick={del}>Delete this trip</button>}
    </div>
  )
}
