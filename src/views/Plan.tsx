import { useMemo } from 'react'
import { CATS } from '../lib/themes'
import { minutes, shortDate } from '../lib/dates'
import { supabase } from '../lib/supabase'
import { useTripCtx } from '../lib/tripctx'
import { errText, useToast } from '../lib/ui'
import { Empty, Icon } from '../components/bits'

export default function Plan() {
  const { data, days, dayIndex, setDayIndex, canEdit, openAdd, openPlace, select, size, go, setMapFilter, refresh } = useTripCtx()
  const toast = useToast()
  const day = days[Math.min(dayIndex, days.length - 1)]

  const stops = useMemo(() => (day ? data.places.filter((p) => p.day === day.date).sort((a, b) => minutes(a.time) - minutes(b.time) || a.sort - b.sort) : []), [data.places, day])
  const unscheduled = data.places.filter((p) => !p.day).length
  const stay = data.stays.find((s) => day && s.check_in && s.check_out && s.check_in <= day.date && day.date <= s.check_out) || data.stays[0]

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

  async function unschedule(id: string, name: string) {
    const { error } = await supabase.from('places').update({ day: null, time: null }).eq('id', id)
    if (error) toast(errText(error)); else { toast(`${name} taken off Day ${day.index + 1}`); refresh() }
  }

  let stayNote = ''
  if (stay) {
    if (stay.check_in === day.date) stayNote = 'Check-in' + (stay.check_in_time ? ' at ' + stay.check_in_time : ' today')
    else if (stay.check_out === day.date) stayNote = 'Check-out' + (stay.check_out_time ? ' by ' + stay.check_out_time : ' today')
    else stayNote = stay.address || (stay.check_in ? `${shortDate(stay.check_in)} – ${shortDate(stay.check_out)}` : '')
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
        {size !== 'desktop' && stops.some((s) => s.lat != null) && (
          <button className="btn pill" onClick={() => { setMapFilter(day.date); go('map') }}><Icon name="map" size={16} /> Map</button>
        )}
      </div>

      {stay && (
        <button className="card row gap stay-strip" onClick={() => go('guests')}>
          <span className="sq accent"><Icon name="home" size={17} /></span>
          <span className="grow left"><span className="b block">{stay.name}</span><span className="muted small">{stayNote || 'Tap to see rooms'}</span></span>
          <span className="link-txt">Rooms</span>
        </button>
      )}

      {stops.length > 0 ? (
        <div className="timeline">
          {stops.map((p, i) => (
            <div className="t-row" key={p.id}>
              <div className="t-rail"><span className="t-num" style={{ background: CATS[p.category].color }}>{i + 1}</span><span className="t-line" /></div>
              <div className="card t-card">
                <button className="t-main" onClick={() => openPlace(p)}>
                  <span className="muted small b">{p.time || 'Anytime'}</span>
                  <span className="b block t-name">{p.name}</span>
                  <span className="muted small block">{CATS[p.category].label}{p.address ? ' · ' + p.address.split(',')[0] : ''}</span>
                  {p.notes && <span className="small block note">{p.notes}</span>}
                </button>
                {canEdit && <button className="icon-btn" aria-label={`Take ${p.name} off this day`} onClick={() => unschedule(p.id, p.name)}><Icon name="close" size={18} /></button>}
              </div>
            </div>
          ))}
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
        <button className="btn ghost" onClick={() => go('discover')}><Icon name="sparkle" size={16} /> Ideas for this day</button>
        <button className="btn ghost" onClick={() => go('places')}>{unscheduled ? `${unscheduled} saved ${unscheduled === 1 ? 'place isn’t' : 'places aren’t'} on a day` : 'Saved places'}</button>
      </div>
    </div>
  )
}
