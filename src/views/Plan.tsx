import { useMemo, useState } from 'react'
import { CATS } from '../lib/themes'
import { minutes, shortDate } from '../lib/dates'
import { distanceLabel } from '../lib/geo'
import { baseStay, stayForNight } from '../lib/stays'
import { supabase } from '../lib/supabase'
import { useTripCtx } from '../lib/tripctx'
import type { Place, Stay } from '../lib/types'
import { errText, useToast } from '../lib/ui'
import { Empty, Icon } from '../components/bits'
import { StaySheet } from './Guests'
import ImportPlan from './ImportPlan'

type Row = { kind: 'place'; p: Place; t: number } | { kind: 'in' | 'out'; s: Stay; t: number }

export default function Plan() {
  const { data, days, dayIndex, setDayIndex, canEdit, openAdd, openPlace, select, size, go, setMapFilter, refresh } = useTripCtx()
  const toast = useToast()
  const [staySheet, setStaySheet] = useState<Stay | 'new' | null>(null)
  const [importing, setImporting] = useState(false)
  const day = days[Math.min(dayIndex, days.length - 1)]

  const stops = useMemo(() => (day ? data.places.filter((p) => p.day === day.date).sort((a, b) => minutes(a.time) - minutes(b.time) || a.sort - b.sort) : []), [data.places, day])
  const wishlist = data.places.filter((p) => !p.day).length

  if (!days.length) {
    return (
      <div className="stack enter">
        <h2 className="h1">Itinerary</h2>
        <Empty>
          Set your trip dates to plan it day by day.
          {canEdit && <button className="btn primary" style={{ marginTop: 12 }} onClick={() => go('settings')}>Set dates</button>}
        </Empty>
      </div>
    )
  }

  const night = stayForNight(data.stays, day.date)
  const from = baseStay(data.stays, day.date)
  const rows: Row[] = stops.map((p) => ({ kind: 'place' as const, p, t: minutes(p.time) }))
  for (const s of data.stays) {
    if (s.check_out === day.date) rows.push({ kind: 'out', s, t: s.check_out_time ? minutes(s.check_out_time) : 600 })
    if (s.check_in === day.date) rows.push({ kind: 'in', s, t: s.check_in_time ? minutes(s.check_in_time) : 900 })
  }
  rows.sort((a, b) => a.t - b.t)
  let n = 0

  async function unschedule(id: string, name: string) {
    const { error } = await supabase.from('places').update({ day: null, time: null }).eq('id', id)
    if (error) toast(errText(error)); else { toast(`${name} moved back to the wishlist`); refresh() }
  }

  return (
    <div className="stack enter">
      <div className="day-chips scroll-x">
        {days.map((d) => (
          <button key={d.date} className={'day-chip' + (d.index === day.index ? ' on' : '')} aria-pressed={d.index === day.index} onClick={() => { setDayIndex(d.index); setMapFilter(d.date); select(null) }}>
            <span className="small">{d.dow}</span>
            <span className="num">{d.num}</span>
          </button>
        ))}
      </div>

      <div className="row between end">
        <div>
          <div className="eyebrow">Day {day.index + 1} · {day.long}</div>
          <h2 className="h1">{stops.length ? `${stops.length} ${stops.length === 1 ? 'stop' : 'stops'}` : 'Open day'}</h2>
        </div>
        {size !== 'desktop' && (stops.some((s) => s.lat != null) || from?.lat != null) && (
          <button className="btn pill" onClick={() => { setMapFilter(day.date); go('map') }}><Icon name="map" size={16} /> Map</button>
        )}
      </div>

      {night ? (
        <button className="card row gap stay-strip" onClick={() => { select('stay:' + night.id, { showMap: true }) }}>
          <span className="sq accent"><Icon name="bed" size={17} /></span>
          <span className="grow left"><span className="muted small block">Tonight</span><span className="b block">{night.name}</span></span>
          <span className="link-txt">On map</span>
        </button>
      ) : data.stays.length > 0 ? (
        day.index < days.length - 1 && <div className="tip small">No stay booked for the night of {shortDate(day.date)}. {canEdit && <button className="link-btn" onClick={() => setStaySheet('new')}>Add one</button>}</div>
      ) : canEdit && (
        <button className="add-row" onClick={() => setStaySheet('new')}>
          <span className="sq soft"><Icon name="bed" size={18} /></span>
          <span className="grow left"><span className="b block">Add where you're staying</span><span className="muted small">Hotel, Airbnb or cabin. You'll see how far everything is from it.</span></span>
        </button>
      )}

      {rows.length > 0 ? (
        <div className="timeline">
          {rows.map((r) => {
            if (r.kind !== 'place') {
              const t = r.kind === 'in' ? r.s.check_in_time : r.s.check_out_time
              return (
                <div className="t-row" key={r.kind + r.s.id}>
                  <div className="t-rail"><span className="t-num stay-num"><Icon name="home" size={14} stroke={2.4} /></span><span className="t-line" /></div>
                  <button className="card t-card stay-card" onClick={() => canEdit && setStaySheet(r.s)}>
                    <span className="t-main">
                      <span className="muted small b">{t || (r.kind === 'in' ? 'Check-in' : 'Check-out')}</span>
                      <span className="b block t-name">{r.kind === 'in' ? 'Check in' : 'Check out'} · {r.s.name}</span>
                      {r.s.confirmation && <span className="muted small block">Confirmation {r.s.confirmation}</span>}
                    </span>
                  </button>
                </div>
              )
            }
            const p = r.p
            n += 1
            const dist = from ? distanceLabel(from, p) : null
            return (
              <div className="t-row" key={p.id}>
                <div className="t-rail"><span className="t-num" style={{ background: CATS[p.category].color }}>{n}</span><span className="t-line" /></div>
                <div className="card t-card">
                  <button className="t-main" onClick={() => openPlace(p)}>
                    <span className="muted small b">{p.time || 'Anytime'}</span>
                    <span className="b block t-name">{p.name}</span>
                    <span className="muted small block">{CATS[p.category].label}{p.address ? ' · ' + p.address.split(',')[0] : ''}</span>
                    {dist && <span className="small block dist"><Icon name="home" size={13} /> {dist}</span>}
                    {p.notes && <span className="small block note">{p.notes}</span>}
                  </button>
                  {canEdit && <button className="icon-btn" aria-label={`Move ${p.name} back to the wishlist`} onClick={() => unschedule(p.id, p.name)}><Icon name="close" size={18} /></button>}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <Empty>Nothing planned for {day.dow} yet.</Empty>
      )}

      {canEdit && (
        <button className="add-row" onClick={() => openAdd({ day: day.date })}>
          <span className="sq soft"><Icon name="plus" size={18} stroke={2.4} /></span>
          <span className="grow left"><span className="b block">Add a place to Day {day.index + 1}</span><span className="muted small">Search, then tap to add</span></span>
        </button>
      )}

      <div className="row gap wrap">
        <button className="btn ghost" onClick={() => go('places')}><Icon name="places" size={16} /> Wishlist{wishlist ? ` · ${wishlist} not planned` : ''}</button>
        <button className="btn ghost" onClick={() => go('discover')}><Icon name="sparkle" size={16} /> Ideas for this day</button>
        {canEdit && <button className="btn ghost" onClick={() => setImporting(true)}><Icon name="lists" size={16} /> Import a plan</button>}
      </div>

      <StaySheet stay={staySheet} onClose={() => setStaySheet(null)} />
      <ImportPlan open={importing} onClose={() => setImporting(false)} />
    </div>
  )
}
