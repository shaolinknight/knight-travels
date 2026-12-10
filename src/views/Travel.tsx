import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useTripCtx } from '../lib/tripctx'
import { fromInputTime, shortDate, toInputTime } from '../lib/dates'
import { sortedStays } from '../lib/stays'
import type { Flight, Stay } from '../lib/types'
import { errText, money, useToast } from '../lib/ui'
import { Avatar, Empty, Icon, Sheet } from '../components/bits'
import { StaySheet } from './Guests'

export function flightTitle(f: Flight): string {
  const code = [f.airline, f.flight_number].filter(Boolean).join(' ')
  const route = [f.from_airport, f.to_airport].filter(Boolean).join(' → ')
  return [code, route].filter(Boolean).join(' · ') || 'Flight'
}

// Stays and flights in one place.
export default function Travel() {
  const { data, canEdit, select } = useTripCtx()
  const [stay, setStay] = useState<Stay | 'new' | null>(null)
  const [flight, setFlight] = useState<Flight | 'new' | null>(null)
  const stays = sortedStays(data.stays)
  const flights = [...data.flights].sort((a, b) => `${a.depart_date}${a.depart_time}`.localeCompare(`${b.depart_date}${b.depart_time}`))
  const name = (id: string) => data.guests.find((g) => g.id === id)

  return (
    <div className="stack enter">
      <div className="row between end wrap gap">
        <h2 className="h1">Stays &amp; flights</h2>
        {canEdit && <div className="row gap"><button className="btn sm" onClick={() => setStay('new')}><Icon name="bed" size={15} /> Add stay</button><button className="btn sm" onClick={() => setFlight('new')}><Icon name="plane" size={15} /> Add flight</button></div>}
      </div>

      <div className="eyebrow">Where you're staying</div>
      {stays.length === 0 && <Empty>No stays yet. Add your hotel, Airbnb or cabin and the itinerary will show where you sleep each night.</Empty>}
      {stays.map((s) => (
        <div className="card pad stack-sm" key={s.id}>
          <div className="row between top gap">
            <div className="row gap top"><span className="sq accent"><Icon name="bed" size={17} /></span><div><div className="b big-text">{s.name}</div><div className="muted small">{s.address}</div></div></div>
            {s.cost != null && <span className="b">{money(Number(s.cost))}</span>}
          </div>
          <div className="two-mini">
            <div className="mini"><span className="eyebrow">Check-in</span>{s.check_in ? shortDate(s.check_in) : '—'}{s.check_in_time ? ' · ' + s.check_in_time : ''}</div>
            <div className="mini"><span className="eyebrow">Check-out</span>{s.check_out ? shortDate(s.check_out) : '—'}{s.check_out_time ? ' · ' + s.check_out_time : ''}</div>
          </div>
          {s.confirmation && <div className="small">Confirmation <b>{s.confirmation}</b></div>}
          <div className="row gap wrap">
            {s.lat != null && <button className="btn sm" onClick={() => select('stay:' + s.id, { showMap: true })}>Show on map</button>}
            {s.link && <a className="btn sm" href={s.link} target="_blank" rel="noopener">Open listing</a>}
            {canEdit && <button className="btn sm ghost" onClick={() => setStay(s)}>Edit</button>}
          </div>
        </div>
      ))}

      <div className="eyebrow" style={{ marginTop: 8 }}>Flights</div>
      {flights.length === 0 && <Empty>No flights yet. Add them to see departures and arrivals on the itinerary.</Empty>}
      {flights.map((f) => (
        <button className="card pad stack-sm flight-card" key={f.id} onClick={() => canEdit && setFlight(f)}>
          <div className="row between small muted b"><span>{[f.airline, f.flight_number].filter(Boolean).join(' ') || 'Flight'}</span><span>{f.depart_date ? shortDate(f.depart_date) : 'Date not set'}</span></div>
          <div className="row between">
            <div><div className="airport">{f.from_airport || '—'}</div><div className="muted small">{f.depart_time || ''}</div></div>
            <Icon name="plane" size={22} style={{ color: 'var(--muted)', transform: 'rotate(45deg)' }} />
            <div className="right"><div className="airport">{f.to_airport || '—'}</div><div className="muted small">{f.arrive_time || ''}{f.arrive_date && f.arrive_date !== f.depart_date ? ` · ${shortDate(f.arrive_date)}` : ''}</div></div>
          </div>
          {f.guest_ids.length > 0 && (
            <div className="row gap wrap">{f.guest_ids.map((id) => { const g = name(id); return g ? <span key={id} className="person-chip sm"><Avatar name={g.name} color={g.color} size={22} />{g.name}</span> : null })}</div>
          )}
          <div className="row gap wrap small">
            {f.confirmation && <span>Confirmation <b>{f.confirmation}</b></span>}
            {f.cost != null && <span className="muted">{money(Number(f.cost))}{f.cost_per_person ? ' each' : ' total'}</span>}
          </div>
        </button>
      ))}

      <StaySheet stay={stay} onClose={() => setStay(null)} />
      <FlightSheet flight={flight} onClose={() => setFlight(null)} />
    </div>
  )
}

export function FlightSheet({ flight, onClose, defaultDate }: { flight: Flight | 'new' | null; onClose: () => void; defaultDate?: string | null }) {
  const { data, size, refresh } = useTripCtx()
  const toast = useToast()
  const f0 = flight === 'new' ? null : flight
  const blank = { airline: '', flight_number: '', from_airport: '', to_airport: '', depart_date: '', depart_time: '', arrive_date: '', arrive_time: '', confirmation: '', cost: '', cost_per_person: true, notes: '', guest_ids: [] as string[] }
  const [f, setF] = useState(blank)
  useEffect(() => {
    if (!flight) return
    setF(f0 ? { airline: f0.airline || '', flight_number: f0.flight_number || '', from_airport: f0.from_airport || '', to_airport: f0.to_airport || '', depart_date: f0.depart_date || '', depart_time: toInputTime(f0.depart_time), arrive_date: f0.arrive_date || '', arrive_time: toInputTime(f0.arrive_time), confirmation: f0.confirmation || '', cost: f0.cost != null ? String(f0.cost) : '', cost_per_person: f0.cost_per_person, notes: f0.notes || '', guest_ids: f0.guest_ids }
      : { ...blank, depart_date: defaultDate || data.trip.start_date || '', arrive_date: defaultDate || data.trip.start_date || '' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flight])
  if (!flight) return null

  async function save() {
    const row = {
      trip_id: data.trip.id, airline: f.airline.trim() || null, flight_number: f.flight_number.trim().toUpperCase() || null,
      from_airport: f.from_airport.trim().toUpperCase() || null, to_airport: f.to_airport.trim().toUpperCase() || null,
      depart_date: f.depart_date || null, depart_time: f.depart_time ? fromInputTime(f.depart_time) : null,
      arrive_date: f.arrive_date || f.depart_date || null, arrive_time: f.arrive_time ? fromInputTime(f.arrive_time) : null,
      confirmation: f.confirmation.trim() || null, cost: f.cost ? Number(f.cost.replace(/[^0-9.]/g, '')) : null, cost_per_person: f.cost_per_person,
      notes: f.notes.trim() || null, guest_ids: f.guest_ids,
    }
    if (!row.from_airport && !row.flight_number) { toast('Add the flight number or where it leaves from'); return }
    const res = f0 ? await supabase.from('flights').update(row).eq('id', f0.id) : await supabase.from('flights').insert(row)
    if (res.error) { toast(errText(res.error)); return }
    toast('Flight saved'); refresh(); onClose()
  }
  async function remove() {
    if (!f0 || !window.confirm('Delete this flight?')) return
    await supabase.from('flights').delete().eq('id', f0.id); refresh(); onClose()
  }
  const toggle = (id: string) => setF({ ...f, guest_ids: f.guest_ids.includes(id) ? f.guest_ids.filter((x) => x !== id) : [...f.guest_ids, id] })

  return (
    <Sheet open size={size} onClose={onClose} title={f0 ? 'Edit flight' : 'Add a flight'} tall>
      <div className="stack">
        <div className="row gap">
          <label className="field grow"><span className="label">Airline</span><input value={f.airline} placeholder="Delta" onChange={(e) => setF({ ...f, airline: e.target.value })} /></label>
          <label className="field w-sm"><span className="label">Flight #</span><input value={f.flight_number} placeholder="DL 412" onChange={(e) => setF({ ...f, flight_number: e.target.value })} /></label>
        </div>
        <div className="row gap">
          <label className="field grow"><span className="label">From</span><input value={f.from_airport} placeholder="SLC" maxLength={40} onChange={(e) => setF({ ...f, from_airport: e.target.value })} /></label>
          <label className="field grow"><span className="label">To</span><input value={f.to_airport} placeholder="LIS" maxLength={40} onChange={(e) => setF({ ...f, to_airport: e.target.value })} /></label>
        </div>
        <div className="row gap">
          <label className="field grow"><span className="label">Departs</span><input type="date" value={f.depart_date} onChange={(e) => setF({ ...f, depart_date: e.target.value, arrive_date: !f.arrive_date || f.arrive_date < e.target.value ? e.target.value : f.arrive_date })} /></label>
          <label className="field w-sm"><span className="label">Time</span><input type="time" value={f.depart_time} onChange={(e) => setF({ ...f, depart_time: e.target.value })} /></label>
        </div>
        <div className="row gap">
          <label className="field grow"><span className="label">Lands</span><input type="date" value={f.arrive_date} min={f.depart_date} onChange={(e) => setF({ ...f, arrive_date: e.target.value })} /></label>
          <label className="field w-sm"><span className="label">Time</span><input type="time" value={f.arrive_time} onChange={(e) => setF({ ...f, arrive_time: e.target.value })} /></label>
        </div>
        <div className="label">Who's on it</div>
        <div className="row gap wrap">
          <button className={'chip' + (f.guest_ids.length === data.guests.length ? ' on' : '')} onClick={() => setF({ ...f, guest_ids: f.guest_ids.length === data.guests.length ? [] : data.guests.map((g) => g.id) })}>Everyone</button>
          {data.guests.map((g) => <button key={g.id} className={'chip' + (f.guest_ids.includes(g.id) ? ' on' : '')} onClick={() => toggle(g.id)}>{g.name}</button>)}
        </div>
        <div className="row gap">
          <label className="field grow"><span className="label">Confirmation</span><input value={f.confirmation} onChange={(e) => setF({ ...f, confirmation: e.target.value })} /></label>
          <label className="field w-sm"><span className="label">Cost</span><input inputMode="decimal" value={f.cost} placeholder="$" onChange={(e) => setF({ ...f, cost: e.target.value })} /></label>
        </div>
        <div className="seg two">
          <button className={f.cost_per_person ? 'on' : ''} onClick={() => setF({ ...f, cost_per_person: true })}>Cost is per person</button>
          <button className={!f.cost_per_person ? 'on' : ''} onClick={() => setF({ ...f, cost_per_person: false })}>Total for everyone</button>
        </div>
        <label className="field"><span className="label">Notes</span><input value={f.notes} placeholder="Seats, bags, layover" onChange={(e) => setF({ ...f, notes: e.target.value })} /></label>
        <button className="btn primary big" onClick={save}>{f0 ? 'Save flight' : 'Add flight'}</button>
        {f0 && <button className="btn danger-ghost" onClick={remove}>Delete flight</button>}
      </div>
    </Sheet>
  )
}
