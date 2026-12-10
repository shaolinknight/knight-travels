import { useEffect, useRef, useState } from 'react'
import { distanceLabel, milesLabel, regionName, resolvePlace, searchPlaces } from '../lib/geo'
import PlaceInfoView from './PlaceInfo'
import { baseStay } from '../lib/stays'
import { CATS, PICKABLE_CATS } from '../lib/themes'
import { TIME_PRESETS, fromInputTime } from '../lib/dates'
import { supabase } from '../lib/supabase'
import { useTripCtx, type Idea } from '../lib/tripctx'
import type { Category, SearchResult } from '../lib/types'
import { errText, useToast } from '../lib/ui'
import { Icon, Sheet } from './bits'

type Picked = { name: string; address: string; lat: number | null; lng: number | null; category: Category; placeId?: string; url?: string }

function isIdea(x: SearchResult | Idea): x is Idea {
  return (x as Idea).why !== undefined
}

export default function AddPlace({ open, onClose, defaultDay, prefill }: { open: boolean; onClose: () => void; defaultDay: string | null; prefill: SearchResult | Idea | null }) {
  const { data, days, size, refresh, canEdit } = useTripCtx()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [searching, setSearching] = useState(false)
  const [searchErr, setSearchErr] = useState<string | null>(null)
  const [picked, setPicked] = useState<Picked | null>(null)
  const [cat, setCat] = useState<Category>('sight')
  const [day, setDay] = useState<string | null>(defaultDay)
  const [time, setTime] = useState<string | null>(null)
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [resolving, setResolving] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  // reset when opened
  useEffect(() => {
    if (!open) return
    setQ(''); setResults([]); setSearchErr(null); setNotes(''); setTime(null); setDay(canEdit ? defaultDay : null)
    if (prefill) {
      const p: Picked = isIdea(prefill)
        ? { name: prefill.name, address: prefill.area, lat: prefill.lat ?? null, lng: prefill.lng ?? null, category: prefill.category }
        : { name: prefill.name, address: prefill.address, lat: Number.isNaN(prefill.lat) ? null : prefill.lat, lng: Number.isNaN(prefill.lng) ? null : prefill.lng, category: prefill.category === 'stay' ? 'other' : prefill.category, placeId: prefill.placeId, url: prefill.url }
      setPicked(p); setCat(p.category === 'other' ? 'sight' : p.category)
    } else {
      setPicked(null)
      window.setTimeout(() => input.current?.focus(), 80)
    }
  }, [open, prefill, defaultDay])

  // search as you type
  useEffect(() => {
    if (!open || picked) return
    const text = q.trim()
    if (text.length < 2) { setResults([]); setSearching(false); return }
    const ctl = new AbortController()
    setSearching(true)
    const t = window.setTimeout(async () => {
      try {
        const st = baseStay(data.stays, day ?? days[0]?.date)
        const near = st?.lat != null ? { lat: st.lat, lng: st.lng } : { lat: data.trip.lat, lng: data.trip.lng }
        const r = await searchPlaces(text, { near, origin: st?.lat != null ? near : null, regions: data.trip.region_codes, radiusKm: st ? 15 : 40, signal: ctl.signal })
        setResults(r); setSearchErr(null)
      } catch (e) {
        if (!ctl.signal.aborted) setSearchErr(errText(e))
      } finally {
        if (!ctl.signal.aborted) setSearching(false)
      }
    }, 280)
    return () => { ctl.abort(); window.clearTimeout(t) }
  }, [q, open, picked, data.trip.lat, data.trip.lng, data.stays, day])

  async function choose(r0: SearchResult) {
    setResolving(true)
    let r = r0
    try { r = await resolvePlace(r0) } catch { /* keep what we have */ }
    setResolving(false)
    const c = r.category === 'stay' || r.category === 'other' ? 'sight' : r.category
    setPicked({ name: r.name, address: r.address, lat: Number.isNaN(r.lat) ? null : r.lat, lng: Number.isNaN(r.lng) ? null : r.lng, category: c, placeId: r.placeId, url: r.url })
    setCat(c)
  }

  async function save() {
    if (!picked) return
    setSaving(true)
    const { error } = await supabase.from('places').insert({
      trip_id: data.trip.id, name: picked.name, address: picked.address || null, lat: picked.lat, lng: picked.lng,
      category: cat, day: canEdit ? day : null, time: canEdit && day ? time : null, notes: notes.trim() || null,
      url: picked.url ?? null, google_place_id: picked.placeId ?? null,
    })
    setSaving(false)
    if (error) { toast(errText(error)); return }
    const d = days.find((x) => x.date === day)
    toast(d ? `${picked.name} added to Day ${d.index + 1}` : `${picked.name} added to the wishlist`)
    refresh()
    onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} size={size} tall title={picked ? 'Add to the trip' : 'Add a place'}>
      {!picked && (
        <div className="stack">
          <label className="search-field big">
            <Icon name="search" size={20} />
            <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${(data.trip.region_codes?.length ? data.trip.region_codes.map(regionName).join(' & ') : data.trip.destination) || 'places'}…`} aria-label="Search for a place" enterKeyHint="search" autoComplete="off" />
            {q && <button className="icon-btn sm" aria-label="Clear" onClick={() => { setQ(''); input.current?.focus() }}><Icon name="close" size={16} /></button>}
          </label>
          {(searching || resolving) && <div className="muted small pulse">{resolving ? 'Getting the details…' : 'Searching…'}</div>}
          {searchErr && <div className="muted small">{searchErr}</div>}
          <div className="results">
            {results.map((r) => (
              <button key={r.key} className="result" onClick={() => choose(r)}>
                <span className="dot lg" style={{ background: CATS[r.category].color }} />
                <span className="grow">
                  <span className="b">{r.name}</span>
                  <span className="muted small block">{r.address || CATS[r.category].label}{r.distanceM != null ? ` · ${milesLabel(r.distanceM)} from your stay` : ''}</span>
                </span>
                <Icon name="plus" size={18} />
              </button>
            ))}
          </div>
          {q.trim().length >= 2 && !searching && (
            <button className="result ghost" onClick={() => { setPicked({ name: q.trim(), address: '', lat: null, lng: null, category: 'sight' }); setCat('sight') }}>
              <Icon name="plus" size={18} />
              <span className="grow"><span className="b">Add “{q.trim()}”</span><span className="muted small block">Without a map pin. You can find it on the map later.</span></span>
            </button>
          )}
          {!q && (
            <div className="tip">
              <b>Tips:</b> type a restaurant, sight or address. On the map you can also press and hold anywhere to drop a pin.
            </div>
          )}
        </div>
      )}

      {picked && (
        <div className="stack">
          <div className="picked">
            <span className="dot lg" style={{ background: CATS[cat].color }} />
            <div className="grow">
              <div className="b">{picked.name}</div>
              <div className="muted small">{picked.address || (picked.lat == null ? 'No map pin' : 'Pinned on the map')}</div>
              {(() => { const st = baseStay(data.stays, day ?? days[0]?.date); const dl = st ? distanceLabel(st, picked) : null; return dl ? <div className="small b dist"><Icon name="home" size={13} /> {dl} from {st?.name}</div> : null })()}
            </div>
            {!prefill && <button className="link-btn" onClick={() => setPicked(null)}>Change</button>}
          </div>
          {picked.placeId && <PlaceInfoView placeId={picked.placeId} compact />}

          <div className="label">What kind of place</div>
          <div className="chips wrap">
            {PICKABLE_CATS.map((c) => (
              <button key={c} className={'chip' + (cat === c ? ' on' : '')} aria-pressed={cat === c} onClick={() => setCat(c)}>
                <span className="dot" style={{ background: CATS[c].color }} />{CATS[c].label}
              </button>
            ))}
          </div>

          {!canEdit && <div className="tip">This goes on the group's wishlist. Whoever is planning can put it on a day.</div>}
          {canEdit && <>
          <div className="label">Which day</div>
          <div className="chips scroll-x">
            <button className={'chip' + (day === null ? ' on' : '')} aria-pressed={day === null} onClick={() => setDay(null)}>Wishlist (no day yet)</button>
            {days.map((d) => (
              <button key={d.date} className={'chip' + (day === d.date ? ' on' : '')} aria-pressed={day === d.date} onClick={() => setDay(d.date)}>Day {d.index + 1} · {d.dow}</button>
            ))}
          </div>

          {day && (
            <>
              <div className="label">About when</div>
              <div className="chips wrap">
                <button className={'chip' + (time === null ? ' on' : '')} onClick={() => setTime(null)}>Anytime</button>
                {TIME_PRESETS.map((tp) => (
                  <button key={tp.time} className={'chip' + (time === tp.time ? ' on' : '')} aria-pressed={time === tp.time} onClick={() => setTime(tp.time)}>{tp.label}</button>
                ))}
                <label className="chip time-chip">
                  <span>Exact</span>
                  <input type="time" aria-label="Exact time" onChange={(e) => setTime(e.target.value ? fromInputTime(e.target.value) : null)} />
                </label>
              </div>
              {time && <div className="muted small">Set for {time}</div>}
            </>
          )}
          </>}

          <label className="field">
            <span className="label">Note (optional)</span>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. book ahead, cash only" />
          </label>

          <button className="btn primary big" disabled={saving} onClick={save}>
            {saving ? 'Adding…' : canEdit && day ? `Add to Day ${(days.find((d) => d.date === day)?.index ?? 0) + 1}` : 'Add to the wishlist'}
          </button>
        </div>
      )}
    </Sheet>
  )
}
