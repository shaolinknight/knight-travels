import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useTripCtx } from '../lib/tripctx'
import type { Basis, BudgetLine } from '../lib/types'
import { errText, money, useToast } from '../lib/ui'
import { Empty, Icon } from '../components/bits'

const BASIS: { v: Basis; label: string; short: string }[] = [
  { v: 'per_person', label: 'per person', short: '/person' },
  { v: 'per_person_day', label: 'per person, per day', short: '/person/day' },
  { v: 'per_night', label: 'per night (whole group)', short: '/night' },
  { v: 'per_day', label: 'per day (whole group)', short: '/day' },
  { v: 'total', label: 'total for the group', short: 'total' },
]
const STARTER: { category: string; basis: Basis }[] = [
  { category: 'Flights', basis: 'per_person' },
  { category: 'Lodging', basis: 'per_night' },
  { category: 'Food & drinks', basis: 'per_person_day' },
  { category: 'Activities & tickets', basis: 'per_person' },
  { category: 'Getting around', basis: 'per_person' },
  { category: 'Cushion', basis: 'total' },
]
const round = (n: number) => Math.round(n * 100) / 100

export default function Budget() {
  const { data, days, canEdit, refresh } = useTripCtx()
  const toast = useToast()
  const going = data.guests.filter((g) => g.rsvp === 'going')
  const autoHead = Math.max(1, going.length)
  const H = data.trip.headcount || autoHead
  const D = Math.max(1, days.length)
  const N = Math.max(1, days.length - 1)

  const calc = (l: { amount: number; basis: Basis }) => {
    const a = l.amount || 0
    switch (l.basis) {
      case 'total': return { group: a, pp: a / H }
      case 'per_person': return { group: a * H, pp: a }
      case 'per_night': return { group: a * N, pp: (a * N) / H }
      case 'per_person_day': return { group: a * D * H, pp: a * D }
      case 'per_day': return { group: a * D, pp: (a * D) / H }
    }
  }
  const staysCost = data.stays.reduce((s, x) => s + (x.cost ? Number(x.cost) : 0), 0)
  const flightsCost = data.flights.reduce((s, f) => s + (f.cost == null ? 0 : f.cost_per_person ? f.cost * Math.max(1, f.guest_ids.length) : f.cost), 0)
  const planGroup = data.budget.reduce((s, l) => s + calc(l).group, 0) + staysCost + flightsCost
  const planPP = planGroup / H
  const spent = data.expenses.reduce((s, e) => s + e.amount, 0)

  async function setHead(v: number | null) {
    const { error } = await supabase.from('trips').update({ headcount: v }).eq('id', data.trip.id)
    if (error) toast(errText(error)); else refresh()
  }
  async function starter() {
    const rows = STARTER.map((x, i) => ({ trip_id: data.trip.id, category: x.category, basis: x.basis, amount: 0, sort: i }))
    const { error } = await supabase.from('budget_lines').insert(rows)
    if (error) toast(errText(error)); else { toast('Fill in a rough number for each line'); refresh() }
  }
  async function addLine() {
    const name = window.prompt('What is it for?', 'Tours')
    if (!name?.trim()) return
    const { error } = await supabase.from('budget_lines').insert({ trip_id: data.trip.id, category: name.trim(), basis: 'per_person', amount: 0, sort: data.budget.length })
    if (error) toast(errText(error)); else refresh()
  }

  return (
    <div className="stack enter">
      <h2 className="h1">Budget</h2>

      <div className="total-card stack-sm">
        <div className="row between top">
          <div><div className="small o85">Estimated per person</div><div className="big-num">{money(round(planPP))}</div></div>
          <div className="right"><div className="small o85">Whole group</div><div className="big-num">{money(round(planGroup))}</div></div>
        </div>
        <div className="small o85">{H} {H === 1 ? 'person' : 'people'} · {D} {D === 1 ? 'day' : 'days'}, {N} {N === 1 ? 'night' : 'nights'}{spent ? ` · ${money(round(spent))} spent so far` : ''}</div>
        {planGroup > 0 && spent > 0 && <div className="bar"><span style={{ width: Math.min(100, (spent / planGroup) * 100) + '%' }} /></div>}
      </div>

      <div className="card pad row between gap wrap">
        <div><div className="b">Planning for {H} {H === 1 ? 'person' : 'people'}</div><div className="muted small">{data.trip.headcount ? `Set by hand. ${autoHead} marked going.` : 'Everyone marked going, open spots included.'}</div></div>
        {canEdit && (
          <div className="stepper">
            <button aria-label="One fewer" onClick={() => setHead(Math.max(1, H - 1))}>−</button>
            <span className="b">{H}</span>
            <button aria-label="One more" onClick={() => setHead(H + 1)}>+</button>
            {data.trip.headcount != null && <button className="link-btn" onClick={() => setHead(null)}>Auto</button>}
          </div>
        )}
      </div>

      <div className="eyebrow">The plan</div>
      {data.budget.length === 0 && staysCost === 0 && flightsCost === 0 && (
        <Empty>
          Rough out the trip cost: flights, lodging, food per day, activities. It works out the cost per person for you.
          {canEdit && <button className="btn primary" style={{ marginTop: 12 }} onClick={starter}>Start with the usual categories</button>}
        </Empty>
      )}
      {staysCost > 0 && (
        <div className="bline">
          <div className="grow"><div className="b">Booked stays</div><div className="muted small">From your {data.stays.length === 1 ? 'stay' : `${data.stays.length} stays`}</div></div>
          <div className="right"><div className="b">{money(round(staysCost / H))}<span className="muted small"> /person</span></div><div className="muted small">{money(round(staysCost))} total</div></div>
        </div>
      )}
      {flightsCost > 0 && (
        <div className="bline">
          <div className="grow"><div className="b">Booked flights</div><div className="muted small">From your {data.flights.length === 1 ? 'flight' : `${data.flights.length} flights`}</div></div>
          <div className="right"><div className="b">{money(round(flightsCost / H))}<span className="muted small"> /person</span></div><div className="muted small">{money(round(flightsCost))} total</div></div>
        </div>
      )}
      {data.budget.map((l) => <Line key={l.id} l={l} calc={calc} canEdit={canEdit} />)}
      {canEdit && data.budget.length > 0 && <button className="add-row slim" onClick={addLine}><Icon name="plus" size={16} /> Add a line</button>}
      {data.budget.some((l) => l.category.toLowerCase().includes('lodg')) && staysCost > 0 && (
        <div className="muted small">You have both a Lodging estimate and booked stays. Set Lodging to $0 once your stays cover it, so it isn't counted twice.</div>
      )}

      <Spending planned={(c) => { const l = data.budget.find((x) => x.category === c); return l ? calc(l).group : 0 }} />
    </div>
  )
}

function Line({ l, calc, canEdit }: { l: BudgetLine; calc: (l: { amount: number; basis: Basis }) => { group: number; pp: number }; canEdit: boolean }) {
  const { refresh } = useTripCtx()
  const toast = useToast()
  const [amt, setAmt] = useState(l.amount ? String(l.amount) : '')
  const [basis, setBasis] = useState<Basis>(l.basis)
  useEffect(() => { setAmt(l.amount ? String(l.amount) : ''); setBasis(l.basis) }, [l.amount, l.basis])
  const live = calc({ amount: Number(amt.replace(/[^0-9.]/g, '')) || 0, basis })

  async function save(patch: Partial<BudgetLine>) {
    const { error } = await supabase.from('budget_lines').update(patch).eq('id', l.id)
    if (error) toast(errText(error)); else refresh()
  }
  async function remove() { await supabase.from('budget_lines').delete().eq('id', l.id); refresh() }

  return (
    <div className="bline">
      <div className="grow stack-xs">
        <div className="row between gap"><span className="b">{l.category}</span>{canEdit && <button className="icon-btn sm" aria-label={`Remove ${l.category}`} onClick={remove}><Icon name="close" size={14} /></button>}</div>
        {canEdit ? (
          <div className="row gap wrap">
            <span className="money-in"><span>$</span><input inputMode="decimal" value={amt} placeholder="0" aria-label={`${l.category} amount`} onChange={(e) => setAmt(e.target.value)} onBlur={() => { const v = Number(amt.replace(/[^0-9.]/g, '')) || 0; if (v !== l.amount) save({ amount: v }) }} /></span>
            <select value={basis} aria-label="How it's counted" onChange={(e) => { const b = e.target.value as Basis; setBasis(b); save({ basis: b }) }}>
              {BASIS.map((b) => <option key={b.v} value={b.v}>{b.label}</option>)}
            </select>
          </div>
        ) : <div className="muted small">{money(l.amount)} {BASIS.find((b) => b.v === l.basis)?.short}</div>}
      </div>
      <div className="right"><div className="b">{money(round(live.pp))}<span className="muted small"> /person</span></div><div className="muted small">{money(round(live.group))} total</div></div>
    </div>
  )
}

function Spending({ planned }: { planned: (category: string) => number }) {
  const { data, canEdit, refresh } = useTripCtx()
  const toast = useToast()
  const going = data.guests.filter((g) => g.rsvp === 'going' && !g.placeholder)
  const people = going.length ? going : data.guests.filter((g) => !g.placeholder)
  const [what, setWhat] = useState('')
  const [amt, setAmt] = useState('')
  const [payer, setPayer] = useState<string>('group')
  const [cat, setCat] = useState<string>('')
  const cats = data.budget.map((l) => l.category)

  // who owes whom, only for things someone paid for themselves
  const paid = data.expenses.filter((e) => e.paid_by)
  const total = paid.reduce((a, e) => a + e.amount, 0)
  const share = people.length ? total / people.length : 0
  const bal = people.map((p) => ({ id: p.id, v: paid.filter((e) => e.paid_by === p.id).reduce((a, e) => a + e.amount, 0) - share }))
  const cred = bal.filter((b) => b.v > 0.005).map((b) => ({ ...b }))
  const debt = bal.filter((b) => b.v < -0.005).map((b) => ({ id: b.id, v: -b.v }))
  const settle: { from: string; to: string; amt: number }[] = []
  for (const d of debt) for (const c of cred) {
    if (d.v < 0.005 || c.v < 0.005) continue
    const a = Math.min(d.v, c.v)
    settle.push({ from: d.id, to: c.id, amt: round(a) }); d.v -= a; c.v -= a
  }
  const name = (id: string | null) => data.guests.find((g) => g.id === id)?.name ?? 'Group'
  const byCat = cats.map((c) => ({ c, plan: planned(c), spent: data.expenses.filter((e) => e.category === c).reduce((a, e) => a + e.amount, 0) })).filter((x) => x.spent > 0)

  async function add() {
    const n = Number(amt.replace(/[^0-9.]/g, ''))
    if (!what.trim() || !(n > 0)) { toast('Add what it was for and an amount'); return }
    const { error } = await supabase.from('expenses').insert({ trip_id: data.trip.id, what: what.trim(), amount: n, paid_by: payer === 'group' ? null : payer, category: cat || null })
    if (error) { toast(errText(error)); return }
    setWhat(''); setAmt(''); toast('Expense added'); refresh()
  }
  async function remove(id: string) { await supabase.from('expenses').delete().eq('id', id); refresh() }

  return (
    <>
      <div className="eyebrow" style={{ marginTop: 10 }}>What's been spent</div>
      {byCat.map((x) => (
        <div className="stack-xs" key={x.c}>
          <div className="row between small"><span className="b">{x.c}</span><span>{money(round(x.spent))}{x.plan ? ` of ${money(round(x.plan))}` : ''}</span></div>
          <div className="bar soft"><span className={x.plan && x.spent > x.plan ? 'over' : ''} style={{ width: x.plan ? Math.min(100, (x.spent / x.plan) * 100) + '%' : '100%' }} /></div>
        </div>
      ))}
      {data.expenses.length === 0 && <div className="muted small">Nothing logged yet. Log deposits and bookings as they happen.</div>}
      {data.expenses.map((e) => (
        <div className="line-row" key={e.id}>
          <div className="grow"><div className="b">{e.what}</div><div className="muted small">{e.paid_by ? `Paid by ${name(e.paid_by)}` : 'Group cost'}{e.category ? ' · ' + e.category : ''}</div></div>
          <b>{money(e.amount)}</b>
          {canEdit && <button className="icon-btn sm" aria-label={`Delete ${e.what}`} onClick={() => remove(e.id)}><Icon name="close" size={14} /></button>}
        </div>
      ))}
      {canEdit && (
        <div className="card pad stack-sm">
          <div className="b">Log an expense</div>
          <div className="row gap">
            <input className="input grow" value={what} onChange={(e) => setWhat(e.target.value)} placeholder="What for?" aria-label="What for" />
            <input className="input w90" value={amt} onChange={(e) => setAmt(e.target.value)} placeholder="$0" inputMode="decimal" aria-label="Amount" />
          </div>
          {cats.length > 0 && (
            <div className="chips scroll-x small">
              {cats.map((c) => <button key={c} className={'chip' + (cat === c ? ' on' : '')} onClick={() => setCat(cat === c ? '' : c)}>{c}</button>)}
            </div>
          )}
          <div className="chips scroll-x small">
            <button className={'chip' + (payer === 'group' ? ' on' : '')} onClick={() => setPayer('group')}>Group cost</button>
            {people.map((p) => <button key={p.id} className={'chip' + (payer === p.id ? ' on' : '')} onClick={() => setPayer(p.id)}>{p.name} paid</button>)}
          </div>
          <button className="btn primary big" onClick={add}>Add expense</button>
        </div>
      )}
      {settle.length > 0 && (
        <>
          <div className="eyebrow" style={{ marginTop: 10 }}>Who owes whom</div>
          <div className="muted small">For things someone paid for themselves, split evenly between everyone going.</div>
          {settle.map((s, i) => <div className="card pad row between" key={i}><span><b>{name(s.from)}</b> owes <b>{name(s.to)}</b></span><b>{money(s.amt)}</b></div>)}
        </>
      )}
    </>
  )
}
