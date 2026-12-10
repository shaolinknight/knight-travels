import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useTripCtx } from '../lib/tripctx'
import { GUEST_COLORS } from '../lib/themes'
import { shortDate } from '../lib/dates'
import { resolvePlace, searchPlaces } from '../lib/geo'
import type { Guest, Role, Rsvp, SearchResult, Stay } from '../lib/types'
import { errText, money, useToast } from '../lib/ui'
import { Avatar, Empty, Icon, Sheet } from '../components/bits'

const RSVP: Record<Rsvp, { label: string; cls: string }> = {
  going: { label: 'Going', cls: 'st-going' }, maybe: { label: 'Maybe', cls: 'st-maybe' },
  invited: { label: 'Invited', cls: 'st-invited' }, no: { label: 'Can’t go', cls: 'st-no' },
}
const BED_KINDS = ['King bed', 'Queen bed', 'Full bed', 'Twin bed', 'Bunk (top)', 'Bunk (bottom)', 'Sofa bed', 'Air mattress', 'Crib']
const BED_CAP: Record<string, number> = { 'King bed': 2, 'Queen bed': 2, 'Full bed': 2, 'Sofa bed': 2, 'Air mattress': 2 }

export default function Guests() {
  const { data, canEdit, isOwner, userId, size, refresh, select } = useTripCtx()
  const toast = useToast()
  const [picked, setPicked] = useState<string | null>(null)
  const [editGuest, setEditGuest] = useState<Guest | 'new' | null>(null)
  const [editStay, setEditStay] = useState<Stay | 'new' | null>(null)
  const [codes, setCodes] = useState<{ editor_code: string | null; viewer_code: string } | null>(null)

  useEffect(() => {
    if (!canEdit) return
    supabase.rpc('invite_codes', { p_trip: data.trip.id }).then(({ data: d }) => { if (d && d[0]) setCodes(d[0]) })
  }, [canEdit, data.trip.id])

  const bedOf = new Map<string, string>()
  for (const a of data.assignments) {
    const bed = data.beds.find((b) => b.id === a.bed_id); const room = bed && data.rooms.find((r) => r.id === bed.room_id)
    if (bed && room) bedOf.set(a.guest_id, `${room.name} · ${bed.kind}`)
  }
  const going = data.guests.filter((g) => g.rsvp === 'going').length
  const openSpots = data.guests.filter((g) => g.placeholder).length

  async function addSpots() {
    const v = window.prompt('How many people are you expecting that you haven\u2019t named yet?', '4')
    const n = Math.min(50, Math.max(0, Math.floor(Number(v))))
    if (!n) return
    const start = data.guests.length
    const rows = Array.from({ length: n }, (_, i) => ({ trip_id: data.trip.id, name: `Guest ${start + i + 1}`, placeholder: true, rsvp: 'going', role: 'viewer', arrive: data.trip.start_date, leave: data.trip.end_date, color: '#9AA3AE' }))
    const { error } = await supabase.from('guests').insert(rows)
    if (error) toast(errText(error)); else { toast(`${n} open ${n === 1 ? 'spot' : 'spots'} added. Tap one to fill in a name later.`); refresh() }
  }
  const maybe = data.guests.filter((g) => g.rsvp === 'maybe').length
  const spots = data.beds.reduce((a, b) => a + b.capacity, 0)
  const filled = data.assignments.length
  const needBed = data.guests.filter((g) => (g.rsvp === 'going' || g.rsvp === 'maybe') && !bedOf.has(g.id))
  const pickedGuest = data.guests.find((g) => g.id === picked)

  async function assign(guestId: string, bedId: string | null) {
    const res = bedId
      ? await supabase.from('bed_assignments').upsert({ guest_id: guestId, bed_id: bedId, trip_id: data.trip.id })
      : await supabase.from('bed_assignments').delete().eq('guest_id', guestId)
    if (res.error) toast(errText(res.error)); else refresh()
  }

  async function cycleRsvp(g: Guest) {
    const order: Rsvp[] = ['going', 'maybe', 'no', 'invited']
    const next = order[(order.indexOf(g.rsvp) + 1) % order.length]
    const res = canEdit
      ? await supabase.from('guests').update({ rsvp: next }).eq('id', g.id)
      : await supabase.rpc('update_my_guest', { p_trip: data.trip.id, p_name: g.name, p_phone: g.phone, p_rsvp: next, p_arrive: g.arrive, p_leave: g.leave, p_travel: g.travel })
    if (res.error) toast(errText(res.error)); else refresh()
  }

  function copy(code: string, role: string) {
    const url = `${window.location.origin}/join/${code}`
    const share = (navigator as Navigator & { share?: (d: ShareData) => Promise<void> }).share
    if (size === 'phone' && share) { share.call(navigator, { title: data.trip.name, text: `Join ${data.trip.name} on Knight Travels`, url }).catch(() => {}); return }
    navigator.clipboard.writeText(url).then(() => toast(`${role} invite link copied`), () => toast(url))
  }

  async function addRoom(stayId: string) {
    const name = window.prompt('Room name', `Bedroom ${data.rooms.filter((r) => r.stay_id === stayId).length + 1}`)
    if (!name) return
    const { data: room, error } = await supabase.from('rooms').insert({ trip_id: data.trip.id, stay_id: stayId, name, sort: data.rooms.length }).select('id').single()
    if (error) { toast(errText(error)); return }
    await supabase.from('beds').insert({ trip_id: data.trip.id, room_id: room.id, kind: 'Queen bed', capacity: 2 })
    refresh()
  }
  async function addBed(roomId: string) {
    await supabase.from('beds').insert({ trip_id: data.trip.id, room_id: roomId, kind: 'Twin bed', capacity: 1, sort: data.beds.length }); refresh()
  }
  async function setBedKind(bedId: string, kind: string) {
    await supabase.from('beds').update({ kind, capacity: BED_CAP[kind] ?? 1 }).eq('id', bedId); refresh()
  }
  async function removeBed(bedId: string) { await supabase.from('beds').delete().eq('id', bedId); refresh() }
  async function removeRoom(roomId: string, name: string) {
    if (!window.confirm(`Remove ${name} and its beds?`)) return
    await supabase.from('rooms').delete().eq('id', roomId); refresh()
  }

  return (
    <div className="stack enter">
      <h2 className="h1">Guests &amp; rooms</h2>
      <div className="row gap wrap">
        <span className="stat">{going} going{openSpots ? ` (${openSpots} unnamed)` : ''}</span>
        {maybe > 0 && <span className="stat">{maybe} maybe</span>}
        {spots > 0 && <span className="stat">{filled} of {spots} beds filled</span>}
      </div>

      <div className="two-col">
        <div className="stack-sm col">
          <div className="row between wrap gap"><div className="h3">Who's coming</div>{canEdit && <span className="row gap"><button className="btn sm" onClick={addSpots}>+ Open spots</button><button className="btn outline sm" onClick={() => setEditGuest('new')}><Icon name="plus" size={14} /> Add guest</button></span>}</div>
          {canEdit && data.guests.length < 3 && <div className="muted small">Don't know everyone yet? Add open spots for the headcount, plan rooms and the budget around them, then fill in names later.</div>}
          {data.guests.map((g) => {
            const mine = g.user_id === userId
            return (
              <div className={'card pad row gap top' + (g.placeholder ? ' placeholder-card' : '')} key={g.id}>
                <Avatar name={g.placeholder ? '?' : g.name} color={g.color} size={40} />
                <button className="plain left grow" onClick={() => (canEdit || mine) && setEditGuest(g)} disabled={!canEdit && !mine}>
                  <span className="row gap wrap"><span className="b">{g.name}{mine ? ' (you)' : ''}</span><span className="muted small">{g.placeholder ? 'Open spot · tap to fill in' : (g.role === 'owner' ? 'Owner' : g.role === 'editor' ? 'Can edit' : 'Can view') + (!g.user_id ? ' · no account' : '')}</span></span>
                  <span className="muted small block">{g.arrive ? `Here ${shortDate(g.arrive)}${g.leave ? ' – ' + shortDate(g.leave) : ''}` : 'Dates not set'}</span>
                  {g.travel && <span className="small block">{g.travel}</span>}
                  <span className="small block b" style={{ color: bedOf.has(g.id) ? 'var(--muted)' : 'var(--accent)' }}>{bedOf.get(g.id) || (g.rsvp === 'going' || g.rsvp === 'maybe' ? (spots ? 'No bed yet' : '') : '')}</span>
                </button>
                <button className={'rsvp ' + RSVP[g.rsvp].cls} disabled={!canEdit && !mine} onClick={() => cycleRsvp(g)} aria-label={`RSVP: ${RSVP[g.rsvp].label}. Tap to change`}>{RSVP[g.rsvp].label}</button>
              </div>
            )
          })}

          {canEdit && codes && (
            <div className="card pad stack-sm">
              <div className="b">Invite people</div>
              <div className="muted small">They sign in with their email and land right in this trip.</div>
              <div className="row gap wrap">
                {isOwner && codes.editor_code && <button className="btn primary grow" onClick={() => copy(codes.editor_code as string, 'Editor')}><Icon name="link" size={16} /> Can edit link</button>}
                <button className="btn grow" onClick={() => copy(codes.viewer_code, 'Viewer')}><Icon name="link" size={16} /> View-only link</button>
              </div>
            </div>
          )}
        </div>

        <div className="stack-sm col">
          <div className="row between"><div className="h3">Where everyone sleeps</div>{canEdit && <button className="btn outline sm" onClick={() => setEditStay('new')}><Icon name="plus" size={14} /> Add a stay</button>}</div>
          {data.stays.length === 0 && <Empty>Add your hotel, Airbnb or cabin to set up rooms and beds.</Empty>}

          {canEdit && needBed.length > 0 && data.beds.length > 0 && (
            <div className="stack-sm">
              <div className="muted small">{pickedGuest ? `Now tap a bed for ${pickedGuest.name}.` : 'Tap someone who needs a bed, then tap a bed.'}</div>
              <div className="row gap wrap">
                {needBed.map((g) => (
                  <button key={g.id} className={'person-chip' + (picked === g.id ? ' on' : '')} aria-pressed={picked === g.id} onClick={() => setPicked(picked === g.id ? null : g.id)}>
                    <Avatar name={g.name} color={g.color} size={28} />{g.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {data.stays.map((s) => (
            <div className="stack-sm" key={s.id}>
              <div className="card pad stack-sm">
                <div className="row between top gap">
                  <div><div className="b big-text">{s.name}</div><div className="muted small">{s.address}</div></div>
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
                  {canEdit && <button className="btn sm ghost" onClick={() => setEditStay(s)}>Edit</button>}
                </div>
              </div>
              {data.rooms.filter((r) => r.stay_id === s.id).map((r) => (
                <div className="card pad stack-sm" key={r.id}>
                  <div className="row between"><span className="b">{r.name}</span>
                    {canEdit && <span className="row gap"><button className="link-btn" onClick={() => addBed(r.id)}>+ Bed</button><button className="icon-btn sm" aria-label={`Remove ${r.name}`} onClick={() => removeRoom(r.id, r.name)}><Icon name="trash" size={15} /></button></span>}
                  </div>
                  {data.beds.filter((b) => b.room_id === r.id).map((b) => {
                    const who = data.assignments.filter((a) => a.bed_id === b.id).map((a) => data.guests.find((g) => g.id === a.guest_id)).filter(Boolean) as Guest[]
                    const open = b.capacity - who.length
                    return (
                      <div className="bed" key={b.id}>
                        <Icon name="bed" size={18} style={{ color: 'var(--muted)' }} />
                        {canEdit ? (
                          <select value={b.kind} aria-label="Bed type" onChange={(e) => setBedKind(b.id, e.target.value)}>
                            {(BED_KINDS.includes(b.kind) ? BED_KINDS : [b.kind, ...BED_KINDS]).map((k) => <option key={k}>{k}</option>)}
                          </select>
                        ) : <span className="small b">{b.kind}</span>}
                        <span className="grow" />
                        {who.map((g) => (
                          <button key={g.id} className="person-chip sm" disabled={!canEdit} aria-label={`Move ${g.name} out of this bed`} onClick={() => assign(g.id, null)}>
                            <Avatar name={g.name} color={g.color} size={22} />{g.name}
                          </button>
                        ))}
                        {canEdit && pickedGuest && open > 0 && (
                          <button className="drop-here" onClick={async () => { await assign(pickedGuest.id, b.id); toast(`${pickedGuest.name} is in ${r.name}`); setPicked(null) }}>Put {pickedGuest.name} here</button>
                        )}
                        {!(canEdit && pickedGuest) && open > 0 && <span className="muted small">{open} open</span>}
                        {canEdit && who.length === 0 && <button className="icon-btn sm" aria-label="Remove bed" onClick={() => removeBed(b.id)}><Icon name="close" size={14} /></button>}
                      </div>
                    )
                  })}
                </div>
              ))}
              {canEdit && <button className="add-row slim" onClick={() => addRoom(s.id)}><Icon name="plus" size={16} /> Add a room</button>}
            </div>
          ))}
        </div>
      </div>

      <GuestSheet guest={editGuest} onClose={() => setEditGuest(null)} />
      <StaySheet stay={editStay} onClose={() => setEditStay(null)} />
    </div>
  )
}

function GuestSheet({ guest, onClose }: { guest: Guest | 'new' | null; onClose: () => void }) {
  const { data, size, canEdit, isOwner, userId, refresh } = useTripCtx()
  const toast = useToast()
  const g = guest === 'new' ? null : guest
  const [f, setF] = useState({ name: '', email: '', phone: '', rsvp: 'invited' as Rsvp, role: 'viewer' as Role, arrive: '', leave: '', travel: '' })
  useEffect(() => {
    if (!guest) return
    setF(g ? { name: g.placeholder ? '' : g.name, email: g.email || '', phone: g.phone || '', rsvp: g.rsvp, role: g.role, arrive: g.arrive || '', leave: g.leave || '', travel: g.travel || '' }
      : { name: '', email: '', phone: '', rsvp: 'invited', role: 'viewer', arrive: data.trip.start_date || '', leave: data.trip.end_date || '', travel: '' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guest])
  if (!guest) return null
  const mine = g?.user_id === userId

  async function save() {
    const name = f.name.trim() || (g ? g.name : `Guest ${data.guests.length + 1}`)
    const named = !!f.name.trim() && !(g?.placeholder && f.name.trim() === g.name)
    let res
    if (!g) {
      res = await supabase.from('guests').insert({ trip_id: data.trip.id, name, placeholder: !f.name.trim(), email: f.email.trim() || null, phone: f.phone.trim() || null, rsvp: f.rsvp, role: 'viewer', arrive: f.arrive || null, leave: f.leave || null, travel: f.travel.trim() || null, color: GUEST_COLORS[data.guests.length % GUEST_COLORS.length] })
    } else if (canEdit) {
      const patch: Partial<Guest> = { name, ...(g.placeholder && named ? { placeholder: false } : {}), email: f.email.trim() || null, phone: f.phone.trim() || null, rsvp: f.rsvp, arrive: f.arrive || null, leave: f.leave || null, travel: f.travel.trim() || null }
      if (isOwner && g.role !== 'owner') patch.role = f.role
      res = await supabase.from('guests').update(patch).eq('id', g.id)
    } else {
      res = await supabase.rpc('update_my_guest', { p_trip: data.trip.id, p_name: name, p_phone: f.phone.trim() || null, p_rsvp: f.rsvp, p_arrive: f.arrive || null, p_leave: f.leave || null, p_travel: f.travel.trim() || null })
    }
    if (res.error) { toast(errText(res.error)); return }
    toast('Saved'); refresh(); onClose()
  }
  async function remove() {
    if (!g || !window.confirm(`Remove ${g.name} from the trip?`)) return
    const { error } = await supabase.from('guests').delete().eq('id', g.id)
    if (error) toast(errText(error)); else { refresh(); onClose() }
  }

  return (
    <Sheet open size={size} onClose={onClose} title={g ? (mine ? 'Your details' : g.placeholder ? 'Fill in this spot' : g.name) : 'Add a guest'}>
      <div className="stack">
        {!g && <div className="muted small">For people without an account (like Grandpa), or to save a spot before they join. If they sign in later with this email, they're matched up.</div>}
        <label className="field"><span className="label">Name</span><input value={f.name} placeholder={g?.placeholder ? 'Who is this?' : 'Leave blank to add an open spot'} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <div className="row gap">
          <label className="field grow"><span className="label">Email</span><input type="email" value={f.email} disabled={!!g?.user_id} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
          <label className="field grow"><span className="label">Phone</span><input type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
        </div>
        <div className="label">Coming?</div>
        <div className="chips wrap">
          {(Object.keys(RSVP) as Rsvp[]).map((r) => <button key={r} className={'chip' + (f.rsvp === r ? ' on' : '')} onClick={() => setF({ ...f, rsvp: r })}>{RSVP[r].label}</button>)}
        </div>
        <div className="row gap">
          <label className="field grow"><span className="label">Arrives</span><input type="date" value={f.arrive} onChange={(e) => setF({ ...f, arrive: e.target.value })} /></label>
          <label className="field grow"><span className="label">Leaves</span><input type="date" value={f.leave} onChange={(e) => setF({ ...f, leave: e.target.value })} /></label>
        </div>
        <label className="field"><span className="label">Getting there</span><input value={f.travel} placeholder="e.g. DL 412 · SLC → LIS · lands 10:55 AM" onChange={(e) => setF({ ...f, travel: e.target.value })} /></label>
        {isOwner && g && g.role !== 'owner' && g.user_id && (
          <>
            <div className="label">Can they change the plan?</div>
            <div className="chips wrap">
              <button className={'chip' + (f.role === 'editor' ? ' on' : '')} onClick={() => setF({ ...f, role: 'editor' })}>Can edit</button>
              <button className={'chip' + (f.role === 'viewer' ? ' on' : '')} onClick={() => setF({ ...f, role: 'viewer' })}>View only</button>
            </div>
          </>
        )}
        <button className="btn primary big" onClick={save}>{g ? 'Save' : 'Add guest'}</button>
        {g && canEdit && g.role !== 'owner' && <button className="btn danger-ghost" onClick={remove}>Remove from trip</button>}
      </div>
    </Sheet>
  )
}

export function StaySheet({ stay, onClose }: { stay: Stay | 'new' | null; onClose: () => void }) {
  const { data, size, refresh } = useTripCtx()
  const toast = useToast()
  const s = stay === 'new' ? null : stay
  const [f, setF] = useState({ name: '', address: '', lat: null as number | null, lng: null as number | null, check_in: '', check_in_time: '', check_out: '', check_out_time: '', confirmation: '', cost: '', link: '' })
  const [q, setQ] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  useEffect(() => {
    if (!stay) return
    setQ(''); setResults([])
    setF(s ? { name: s.name, address: s.address || '', lat: s.lat, lng: s.lng, check_in: s.check_in || '', check_in_time: s.check_in_time || '', check_out: s.check_out || '', check_out_time: s.check_out_time || '', confirmation: s.confirmation || '', cost: s.cost != null ? String(s.cost) : '', link: s.link || '' }
      : { name: '', address: '', lat: null, lng: null, check_in: data.trip.start_date || '', check_in_time: '3:00 PM', check_out: data.trip.end_date || '', check_out_time: '11:00 AM', confirmation: '', cost: '', link: '' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stay])
  useEffect(() => {
    if (q.trim().length < 3) { setResults([]); return }
    const ctl = new AbortController()
    const t = window.setTimeout(() => searchPlaces(q, { near: { lat: data.trip.lat, lng: data.trip.lng }, regions: data.trip.region_codes, radiusKm: 50, signal: ctl.signal }).then(setResults).catch(() => {}), 300)
    return () => { ctl.abort(); window.clearTimeout(t) }
  }, [q, data.trip.lat, data.trip.lng])
  if (!stay) return null

  async function save() {
    if (!f.name.trim()) { toast('Give the stay a name'); return }
    const row = { trip_id: data.trip.id, name: f.name.trim(), address: f.address || null, lat: f.lat, lng: f.lng, check_in: f.check_in || null, check_in_time: f.check_in_time || null, check_out: f.check_out || null, check_out_time: f.check_out_time || null, confirmation: f.confirmation || null, cost: f.cost ? Number(f.cost.replace(/[^0-9.]/g, '')) : null, link: f.link || null }
    if (s) {
      const { error } = await supabase.from('stays').update(row).eq('id', s.id)
      if (error) { toast(errText(error)); return }
    } else {
      const { data: ins, error } = await supabase.from('stays').insert(row).select('id').single()
      if (error) { toast(errText(error)); return }
      const { data: room } = await supabase.from('rooms').insert({ trip_id: data.trip.id, stay_id: ins.id, name: 'Bedroom 1' }).select('id').single()
      if (room) await supabase.from('beds').insert({ trip_id: data.trip.id, room_id: room.id, kind: 'Queen bed', capacity: 2 })
    }
    toast('Saved'); refresh(); onClose()
  }
  async function remove() {
    if (!s || !window.confirm(`Remove ${s.name} and its rooms?`)) return
    await supabase.from('stays').delete().eq('id', s.id); refresh(); onClose()
  }

  return (
    <Sheet open size={size} onClose={onClose} title={s ? 'Edit stay' : 'Add a stay'} tall>
      <div className="stack">
        <label className="field"><span className="label">Name</span><input value={f.name} placeholder="e.g. Airbnb in Príncipe Real" onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="field"><span className="label">Find the address</span>
          <input value={q} placeholder={f.address || 'Search the hotel or street'} onChange={(e) => setQ(e.target.value)} />
        </label>
        {results.length > 0 && (
          <div className="results">
            {results.slice(0, 5).map((r) => (
              <button key={r.key} className="result" onClick={async () => { const d = await resolvePlace(r).catch(() => r); setF({ ...f, address: [d.name, d.address].filter(Boolean).join(', '), lat: Number.isNaN(d.lat) ? null : d.lat, lng: Number.isNaN(d.lng) ? null : d.lng, name: f.name || d.name }); setQ(''); setResults([]) }}>
                <Icon name="pin" size={16} /><span className="grow"><span className="b">{r.name}</span><span className="muted small block">{r.address}</span></span>
              </button>
            ))}
          </div>
        )}
        {f.address && <div className="small row gap"><Icon name="pin" size={14} />{f.address}</div>}
        <div className="row gap">
          <label className="field grow"><span className="label">Check-in</span><input type="date" value={f.check_in} onChange={(e) => setF({ ...f, check_in: e.target.value })} /></label>
          <label className="field grow"><span className="label">Time</span><input value={f.check_in_time} onChange={(e) => setF({ ...f, check_in_time: e.target.value })} /></label>
        </div>
        <div className="row gap">
          <label className="field grow"><span className="label">Check-out</span><input type="date" value={f.check_out} onChange={(e) => setF({ ...f, check_out: e.target.value })} /></label>
          <label className="field grow"><span className="label">Time</span><input value={f.check_out_time} onChange={(e) => setF({ ...f, check_out_time: e.target.value })} /></label>
        </div>
        <div className="row gap">
          <label className="field grow"><span className="label">Confirmation #</span><input value={f.confirmation} onChange={(e) => setF({ ...f, confirmation: e.target.value })} /></label>
          <label className="field grow"><span className="label">Total cost</span><input inputMode="decimal" value={f.cost} placeholder="$" onChange={(e) => setF({ ...f, cost: e.target.value })} /></label>
        </div>
        <label className="field"><span className="label">Listing link</span><input type="url" value={f.link} placeholder="https://" onChange={(e) => setF({ ...f, link: e.target.value })} /></label>
        <button className="btn primary big" onClick={save}>{s ? 'Save' : 'Add stay'}</button>
        {s && <button className="btn danger-ghost" onClick={remove}>Remove stay</button>}
      </div>
    </Sheet>
  )
}
