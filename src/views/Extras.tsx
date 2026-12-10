import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useTripCtx, type View } from '../lib/tripctx'
import { THEMES, guessVibe } from '../lib/themes'
import { searchPlaces } from '../lib/geo'
import type { SearchResult, Vibe } from '../lib/types'
import { errText, money, useToast } from '../lib/ui'
import { Empty, Icon, Illo } from '../components/bits'

// ---------------- Budget ----------------
export function Budget() {
  const { data, canEdit, refresh } = useTripCtx()
  const toast = useToast()
  const going = data.guests.filter((g) => g.rsvp === 'going')
  const people = going.length ? going : data.guests
  const [what, setWhat] = useState('')
  const [amt, setAmt] = useState('')
  const [payer, setPayer] = useState<string | null>(null)
  const me = data.guests.find((g) => g.user_id && g.role === 'owner')
  const payerId = payer && people.some((p) => p.id === payer) ? payer : people[0]?.id ?? me?.id ?? null

  const total = data.expenses.reduce((a, e) => a + e.amount, 0)
  const share = people.length ? total / people.length : 0
  const bal = people.map((p) => ({ id: p.id, v: data.expenses.filter((e) => e.paid_by === p.id).reduce((a, e) => a + e.amount, 0) - share }))
  const cred = bal.filter((b) => b.v > 0.005).map((b) => ({ ...b }))
  const debt = bal.filter((b) => b.v < -0.005).map((b) => ({ id: b.id, v: -b.v }))
  const settle: { from: string; to: string; amt: number }[] = []
  for (const d of debt) for (const c of cred) {
    if (d.v < 0.005 || c.v < 0.005) continue
    const a = Math.min(d.v, c.v)
    settle.push({ from: d.id, to: c.id, amt: Math.round(a * 100) / 100 }); d.v -= a; c.v -= a
  }
  const name = (id: string | null) => data.guests.find((g) => g.id === id)?.name ?? 'Someone'

  async function add() {
    const n = Number(amt.replace(/[^0-9.]/g, ''))
    if (!what.trim() || !(n > 0)) { toast('Add what it was for and an amount'); return }
    const { error } = await supabase.from('expenses').insert({ trip_id: data.trip.id, what: what.trim(), amount: n, paid_by: payerId })
    if (error) { toast(errText(error)); return }
    setWhat(''); setAmt(''); toast(`Added and split ${people.length} ways`); refresh()
  }
  async function remove(id: string) { await supabase.from('expenses').delete().eq('id', id); refresh() }

  return (
    <div className="stack enter">
      <h2 className="h1">Budget</h2>
      <div className="total-card">
        <div><div className="small o85">Trip total</div><div className="big-num">{money(total)}</div></div>
        <div className="right"><div className="small o85">Each of {people.length}</div><div className="big-num">{money(Math.round(share * 100) / 100)}</div></div>
      </div>
      <div className="eyebrow">Who owes whom</div>
      {settle.length === 0 ? <div className="muted">Everyone is square.</div> : settle.map((s, i) => (
        <div className="card pad row between" key={i}><span><b>{name(s.from)}</b> owes <b>{name(s.to)}</b></span><b>{money(s.amt)}</b></div>
      ))}
      <div className="eyebrow">Expenses · split evenly between everyone going</div>
      {data.expenses.length === 0 && <Empty>No expenses yet.</Empty>}
      {data.expenses.map((e) => (
        <div className="line-row" key={e.id}>
          <div className="grow"><div className="b">{e.what}</div><div className="muted small">Paid by {name(e.paid_by)}</div></div>
          <b>{money(e.amount)}</b>
          {canEdit && <button className="icon-btn sm" aria-label={`Delete ${e.what}`} onClick={() => remove(e.id)}><Icon name="close" size={14} /></button>}
        </div>
      ))}
      {canEdit && people.length > 0 && (
        <div className="card pad stack-sm">
          <div className="b">Add an expense</div>
          <div className="row gap">
            <input className="input grow" value={what} onChange={(e) => setWhat(e.target.value)} placeholder="What for?" aria-label="What for" />
            <input className="input w90" value={amt} onChange={(e) => setAmt(e.target.value)} placeholder="$0" inputMode="decimal" aria-label="Amount" />
          </div>
          <div className="row gap wrap"><span className="muted small">Paid by</span>
            {people.map((p) => <button key={p.id} className={'chip' + (payerId === p.id ? ' on' : '')} onClick={() => setPayer(p.id)}>{p.name}</button>)}
          </div>
          <button className="btn primary big" onClick={add}>Add expense</button>
        </div>
      )}
    </div>
  )
}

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
    { v: 'places', label: 'Saved places', sub: `${data.places.length} places, voted by the group`, icon: 'places' },
    { v: 'budget', label: 'Budget', sub: 'Split costs, see who owes whom', icon: 'budget' },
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

  useEffect(() => {
    if (!typing || dest.trim().length < 3) { setResults([]); return }
    const ctl = new AbortController()
    const tm = window.setTimeout(() => searchPlaces(dest, undefined, ctl.signal, { cities: true }).then(setResults).catch(() => {}), 300)
    return () => { ctl.abort(); window.clearTimeout(tm) }
  }, [dest, typing])

  if (!canEdit) return <div className="stack enter"><h2 className="h1">Trip settings</h2><Empty>Only people who can edit can change the trip settings.</Empty></div>

  async function save() {
    if (end && start && end < start) { toast('The end date is before the start'); return }
    const { error } = await supabase.from('trips').update({ name: name.trim() || t.name, destination: dest.trim() || null, lat: loc.lat, lng: loc.lng, start_date: start || null, end_date: end || start || null, vibe }).eq('id', t.id)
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
            <button key={r.key} className="result" onClick={() => { const label = [r.name, r.address.split(',').pop()?.trim()].filter(Boolean).join(', '); setDest(label); setLoc({ lat: r.lat, lng: r.lng }); setVibe(guessVibe(label)); setTyping(false); setResults([]) }}>
              <Icon name="pin" size={16} /><span className="grow"><span className="b">{r.name}</span><span className="muted small block">{r.address}</span></span>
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
