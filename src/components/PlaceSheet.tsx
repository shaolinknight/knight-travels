import { useEffect, useState } from 'react'
import { CATS, PICKABLE_CATS } from '../lib/themes'
import { TIME_PRESETS, fromInputTime, toInputTime } from '../lib/dates'
import { gmapsLink } from '../lib/geo'
import { supabase } from '../lib/supabase'
import { useTripCtx } from '../lib/tripctx'
import type { Category, Place } from '../lib/types'
import { errText, useToast } from '../lib/ui'
import { Icon, Sheet } from './bits'
import PlaceInfoView from './PlaceInfo'
import { distanceLabel } from '../lib/geo'
import { baseStay } from '../lib/stays'

export default function PlaceSheet({ place, onClose }: { place: Place | null; onClose: () => void }) {
  const { days, size, canEdit, refresh, select, data } = useTripCtx()
  const toast = useToast()
  const [day, setDay] = useState<string | null>(null)
  const [time, setTime] = useState<string | null>(null)
  const [cat, setCat] = useState<Category>('sight')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!place) return
    setDay(place.day); setTime(place.time); setCat(place.category); setNotes(place.notes || '')
  }, [place])

  if (!place) return null
  const adder = data.guests.find((g) => g.user_id === place.added_by)

  async function save(patch: Partial<Place>, msg?: string) {
    if (!place) return
    setBusy(true)
    const { error } = await supabase.from('places').update(patch).eq('id', place.id)
    setBusy(false)
    if (error) { toast(errText(error)); return false }
    if (msg) toast(msg)
    refresh()
    return true
  }

  async function remove() {
    if (!place) return
    if (!window.confirm(`Delete ${place.name} from the trip?`)) return
    const { error } = await supabase.from('places').delete().eq('id', place.id)
    if (error) { toast(errText(error)); return }
    toast(`${place.name} deleted`)
    refresh()
    onClose()
  }

  const dirty = day !== place.day || time !== place.time || cat !== place.category || (notes || '') !== (place.notes || '')

  return (
    <Sheet open={!!place} onClose={onClose} size={size} title={place.name}>
      <div className="stack">
        <div className="muted small">{CATS[place.category].label}{place.address ? ' · ' + place.address : ''}{adder ? ' · added by ' + adder.name : ''}</div>
        {(() => { const st = baseStay(data.stays, place.day ?? days[0]?.date); const dl = st ? distanceLabel(st, place) : null; return dl ? <div className="small b dist"><Icon name="home" size={13} /> {dl} from {st?.name}</div> : null })()}
        {place.google_place_id && <PlaceInfoView placeId={place.google_place_id} />}
        <div className="row gap">
          <a className="btn" href={place.url || gmapsLink(place.name, place.lat, place.lng)} target="_blank" rel="noopener">Open in Google Maps</a>
          {place.lat != null && <button className="btn" onClick={() => { select(place.id, { showMap: true }); onClose() }}>Show on map</button>}
        </div>

        {canEdit ? (
          <>
            <div className="h3" style={{ marginTop: 6 }}>Plan it</div>
            <div className="label">Which day</div>
            <div className="chips scroll-x">
              <button className={'chip' + (day === null ? ' on' : '')} onClick={() => setDay(null)}>Wishlist</button>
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
                    <button key={tp.time} className={'chip' + (time === tp.time ? ' on' : '')} onClick={() => setTime(tp.time)}>{tp.label}</button>
                  ))}
                  <label className="chip time-chip"><span>{time && !TIME_PRESETS.some((x) => x.time === time) ? time : 'Exact'}</span>
                    <input type="time" aria-label="Exact time" defaultValue={toInputTime(time)} onChange={(e) => setTime(e.target.value ? fromInputTime(e.target.value) : null)} />
                  </label>
                </div>
              </>
            )}
            <div className="label">Kind</div>
            <div className="chips wrap">
              {PICKABLE_CATS.map((c) => (
                <button key={c} className={'chip' + (cat === c ? ' on' : '')} onClick={() => setCat(c)}><span className="dot" style={{ background: CATS[c].color }} />{CATS[c].label}</button>
              ))}
            </div>
            <label className="field"><span className="label">Note</span><input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Add a note for the group" /></label>
            <button className="btn primary big" disabled={!dirty || busy} onClick={async () => { if (await save({ day, time: day ? time : null, category: cat, notes: notes.trim() || null }, 'Saved')) onClose() }}>Save changes</button>
            <button className="btn danger-ghost" onClick={remove}><Icon name="trash" size={16} /> Delete place</button>
          </>
        ) : (
          <>
            {place.day && <div className="b">Day {(days.find((d) => d.date === place.day)?.index ?? 0) + 1}{place.time ? ' · ' + place.time : ''}</div>}
            {place.notes && <div>{place.notes}</div>}
          </>
        )}

      </div>
    </Sheet>
  )
}
