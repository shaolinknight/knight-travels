import { useEffect, useRef, useState } from 'react'
import { supabase } from './lib/supabase'
import { THEMES, applyTheme, guessVibe } from './lib/themes'
import { countdown, dateRange } from './lib/dates'
import { resolvePlace, searchPlaces } from './lib/geo'
import { TRIP_COLUMNS } from './lib/useTrip'
import type { SearchResult, Trip, Vibe } from './lib/types'
import { errText, useSize, useToast } from './lib/ui'
import { Icon, Illo, Sheet } from './components/bits'

interface TripRow extends Trip { people: number; role: string }

export default function Home({ userId, email, navigate }: { userId: string; email: string; navigate: (p: string) => void }) {
  const size = useSize()
  const toast = useToast()
  const root = useRef<HTMLDivElement>(null)
  const [trips, setTrips] = useState<TripRow[] | null>(null)
  const [name, setName] = useState('')
  const [creating, setCreating] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)

  useEffect(() => { applyTheme(null, THEMES.city); document.title = 'Knight Travels' }, [])

  async function load() {
    const [{ data: mine, error }, { data: prof }] = await Promise.all([
      supabase.from('guests').select('trip_id, role').eq('user_id', userId),
      supabase.from('profiles').select('name').eq('id', userId).maybeSingle(),
    ])
    if (error) { toast(errText(error)); setTrips([]); return }
    setName(prof?.name || '')
    if (!prof?.name || prof.name === email.split('@')[0]) setProfileOpen(true)
    const ids = (mine ?? []).map((m) => m.trip_id)
    if (!ids.length) { setTrips([]); return }
    const [{ data: ts }, { data: gs }] = await Promise.all([
      supabase.from('trips').select(TRIP_COLUMNS).in('id', ids),
      supabase.from('guests').select('trip_id, rsvp').in('trip_id', ids),
    ])
    const rows = ((ts ?? []) as Trip[]).map((t) => ({
      ...t, role: mine?.find((m) => m.trip_id === t.id)?.role ?? 'viewer',
      people: (gs ?? []).filter((g) => g.trip_id === t.id && g.rsvp === 'going').length,
    }))
    const today = new Date().toISOString().slice(0, 10)
    rows.sort((a, b) => {
      const ap = (a.end_date || a.start_date || '9999') < today, bp = (b.end_date || b.start_date || '9999') < today
      if (ap !== bp) return ap ? 1 : -1
      return (a.start_date || '9999').localeCompare(b.start_date || '9999')
    })
    setTrips(rows)
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load() }, [userId])

  const first = (name || email.split('@')[0]).split(' ')[0]
  const today = new Date().toISOString().slice(0, 10)
  const upcoming = (trips ?? []).filter((t) => (t.end_date || t.start_date || '9999') >= today)
  const past = (trips ?? []).filter((t) => (t.end_date || t.start_date || '9999') < today)

  return (
    <div ref={root} className="home">
      <header className="home-head">
        <div className="brand"><span className="brand-mark">K</span><span className="brand-name">Knight Travels</span></div>
        <button className="plain me-btn" onClick={() => setProfileOpen(true)} aria-label="Your profile"><Icon name="user" size={20} /></button>
      </header>
      <div className="home-inner">
        <div className="hello">
          <div className="eyebrow">Hi {first}</div>
          <h1 className="display">Where to next?</h1>
        </div>

        {trips === null && <div className="trip-grid">{[0, 1, 2].map((i) => <div key={i} className="shim tall" />)}</div>}

        {trips && trips.length === 0 && (
          <div className="first-trip">
            <Illo theme={THEMES.beach} height={70} />
            <div className="b big-text">Plan your first trip</div>
            <div className="muted">Add the places, the people and where everyone sleeps. Your group sees changes as you make them.</div>
            <button className="btn primary big" onClick={() => setCreating(true)}><Icon name="plus" size={18} /> Start a trip</button>
          </div>
        )}

        {upcoming.length > 0 && (
          <div className="trip-grid">
            {upcoming.map((t) => <TripCard key={t.id} t={t} onOpen={() => navigate('/trip/' + t.id + '/plan')} />)}
            <button className="trip-card new" onClick={() => setCreating(true)}><Icon name="plus" size={26} /><span className="b">Plan a new trip</span></button>
          </div>
        )}
        {trips && trips.length > 0 && upcoming.length === 0 && (
          <button className="btn primary big" onClick={() => setCreating(true)}><Icon name="plus" size={18} /> Plan a new trip</button>
        )}
        {past.length > 0 && (
          <>
            <div className="eyebrow" style={{ marginTop: 18 }}>Past trips</div>
            <div className="trip-grid">{past.map((t) => <TripCard key={t.id} t={t} past onOpen={() => navigate('/trip/' + t.id + '/plan')} />)}</div>
          </>
        )}
      </div>

      <NewTrip open={creating} size={size} onClose={() => setCreating(false)} onCreated={(id) => navigate('/trip/' + id + '/plan')} />
      <Sheet open={profileOpen} onClose={() => setProfileOpen(false)} size={size} title="What should friends call you?">
        <ProfileForm userId={userId} email={email} name={name} onSaved={(n) => { setName(n); setProfileOpen(false) }} />
      </Sheet>
    </div>
  )
}

function TripCard({ t, onOpen, past }: { t: TripRow; onOpen: () => void; past?: boolean }) {
  const th = THEMES[t.vibe]
  return (
    <button className={'trip-card' + (past ? ' past' : '')} onClick={onOpen} style={{ background: th.bg, color: th.ink, borderColor: th.line }}>
      <div className="trip-card-art" style={{ background: th.sunk }}><Illo theme={th} height={84} /></div>
      <div className="trip-card-body">
        <span className="trip-card-when" style={{ background: th.soft, color: th.softInk }}>{countdown(t.start_date, t.end_date)}</span>
        <span className="trip-card-name" style={{ fontFamily: `${th.font}, Inter, sans-serif` }}>{t.name}</span>
        <span className="small" style={{ color: th.muted }}>{dateRange(t.start_date, t.end_date)}{t.destination ? ' · ' + t.destination.split(',')[0] : ''}</span>
        <span className="small" style={{ color: th.muted }}>{t.people} going · {t.role === 'owner' ? 'You planned it' : t.role === 'editor' ? 'You can edit' : 'View only'}</span>
      </div>
    </button>
  )
}

function NewTrip({ open, size, onClose, onCreated }: { open: boolean; size: 'phone' | 'tablet' | 'desktop'; onClose: () => void; onCreated: (id: string) => void }) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [q, setQ] = useState('')
  const [dest, setDest] = useState<SearchResult | null>(null)
  const [results, setResults] = useState<SearchResult[]>([])
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [vibe, setVibe] = useState<Vibe>('city')
  const [vibeTouched, setVibeTouched] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => { if (open) { setName(''); setQ(''); setDest(null); setResults([]); setStart(''); setEnd(''); setVibe('city'); setVibeTouched(false) } }, [open])
  useEffect(() => {
    if (dest || q.trim().length < 2) { setResults([]); return }
    const ctl = new AbortController()
    const t = window.setTimeout(() => searchPlaces(q, { cities: true, signal: ctl.signal }).then(setResults).catch(() => {}), 280)
    return () => { ctl.abort(); window.clearTimeout(t) }
  }, [q, dest])

  const label = dest ? [dest.name, dest.address.split(',').pop()?.trim()].filter((x, i, a) => x && a.indexOf(x) === i).join(', ') : q.trim()
  useEffect(() => { if (!vibeTouched) setVibe(guessVibe(label)) }, [label, vibeTouched])

  async function create() {
    if (!label) { toast('Where are you going?'); return }
    if (end && start && end < start) { toast('The end date is before the start'); return }
    setBusy(true)
    const { data, error } = await supabase.rpc('create_trip', {
      p_name: name.trim() || `${label.split(',')[0]} trip`, p_destination: label, p_lat: dest && !Number.isNaN(dest.lat) ? dest.lat : null, p_lng: dest && !Number.isNaN(dest.lng) ? dest.lng : null,
      p_start: start || null, p_end: end || start || null, p_vibe: vibe,
    })
    setBusy(false)
    if (error) { toast(errText(error)); return }
    if (dest?.countryCode) await supabase.from('trips').update({ region_codes: [dest.countryCode] }).eq('id', data as string)
    localStorage.setItem('kt-vibe:' + data, vibe)
    onCreated(data as string)
  }

  return (
    <Sheet open={open} onClose={onClose} size={size} title="New trip" tall>
      <div className="stack">
        <label className="field"><span className="label">Where to?</span>
          <input value={dest ? label : q} onChange={(e) => { setDest(null); setQ(e.target.value) }} placeholder="City, park or region" autoFocus />
        </label>
        {results.length > 0 && (
          <div className="results">
            {results.slice(0, 6).map((r) => (
              <button key={r.key} className="result" onClick={async () => { setResults([]); const d = await resolvePlace(r).catch(() => r); setDest({ ...d, name: r.name, address: r.address || d.address }) }}>
                <Icon name="pin" size={16} /><span className="grow"><span className="b">{r.name}</span><span className="muted small block">{r.address}</span></span>
              </button>
            ))}
          </div>
        )}
        <label className="field"><span className="label">Trip name</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder={label ? `${label.split(',')[0]} trip` : 'e.g. Lisbon Crew'} /></label>
        <div className="row gap">
          <label className="field grow"><span className="label">Starts</span><input type="date" value={start} onChange={(e) => { setStart(e.target.value); if (!end || end < e.target.value) setEnd(e.target.value) }} /></label>
          <label className="field grow"><span className="label">Ends</span><input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} /></label>
        </div>
        <div className="label">Look &amp; feel {!vibeTouched && label ? '· picked from the destination' : ''}</div>
        <div className="vibes">
          {(Object.keys(THEMES) as Vibe[]).map((k) => (
            <button key={k} className={'vibe' + (vibe === k ? ' on' : '')} aria-pressed={vibe === k} onClick={() => { setVibe(k); setVibeTouched(true) }} style={{ background: THEMES[k].bg, color: THEMES[k].ink, borderColor: vibe === k ? THEMES[k].accent : THEMES[k].line }}>
              <Illo theme={THEMES[k]} height={34} />
              <span className="b" style={{ fontFamily: `${THEMES[k].font}, Inter, sans-serif` }}>{THEMES[k].label}</span>
            </button>
          ))}
        </div>
        <button className="btn primary big" disabled={busy} onClick={create}>{busy ? 'Creating…' : 'Create trip'}</button>
      </div>
    </Sheet>
  )
}

function ProfileForm({ userId, email, name, onSaved }: { userId: string; email: string; name: string; onSaved: (n: string) => void }) {
  const toast = useToast()
  const [n, setN] = useState(name)
  useEffect(() => setN(name), [name])
  async function save() {
    const { error } = await supabase.from('profiles').update({ name: n.trim() }).eq('id', userId)
    if (error) { toast(errText(error)); return }
    await supabase.from('guests').update({ name: n.trim() }).eq('user_id', userId).then(() => {}, () => {})
    toast('Saved'); onSaved(n.trim())
  }
  return (
    <div className="stack">
      <div className="muted small">Signed in as {email}</div>
      <label className="field"><span className="label">Your name</span><input value={n} onChange={(e) => setN(e.target.value)} placeholder="What friends call you" /></label>
      <button className="btn primary big" onClick={save}>Save</button>
      <button className="btn ghost" onClick={() => supabase.auth.signOut()}>Sign out</button>
    </div>
  )
}
