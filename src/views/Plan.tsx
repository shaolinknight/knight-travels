import { useEffect, useRef, useState } from 'react'
import { CATS, dayColor } from '../lib/themes'
import { minutes } from '../lib/dates'
import { distanceLabel } from '../lib/geo'
import { baseStay, stayForNight } from '../lib/stays'
import { supabase } from '../lib/supabase'
import { useTripCtx } from '../lib/tripctx'
import type { Flight, Place, Stay } from '../lib/types'
import { errText, useToast } from '../lib/ui'
import { Empty, Icon } from '../components/bits'
import { StaySheet } from './Guests'
import { FlightSheet, flightTitle } from './Travel'
import ImportPlan from './ImportPlan'

type Row =
  | { kind: 'place'; p: Place; t: number }
  | { kind: 'in' | 'out'; s: Stay; t: number }
  | { kind: 'dep' | 'arr'; f: Flight; t: number }

// The whole trip on one scrolling page, one color per day.
export default function Plan() {
  const { data, days, dayIndex, setDayIndex, canEdit, openAdd, openPlace, select, size, go, setMapFilter, refresh } = useTripCtx()
  const toast = useToast()
  const [staySheet, setStaySheet] = useState<Stay | 'new' | null>(null)
  const [flightSheet, setFlightSheet] = useState<Flight | 'new' | null>(null)
  const [flightDate, setFlightDate] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const sections = useRef<(HTMLElement | null)[]>([])
  const navRef = useRef<HTMLDivElement>(null)
  const jumping = useRef(false)
  const wishlist = data.places.filter((p) => !p.day).length

  // highlight the day you're scrolled to (and follow it on the side map)
  useEffect(() => {
    const els = sections.current.filter(Boolean) as HTMLElement[]
    if (!els.length) return
    const io = new IntersectionObserver((entries) => {
      if (jumping.current) return
      const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
      if (!top) return
      const i = Number((top.target as HTMLElement).dataset.i)
      setDayIndex(i)
      if (size === 'desktop') setMapFilter(days[i].date)
    }, { rootMargin: '-35% 0px -60% 0px' })
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days.length, size])

  // start at the chosen day (e.g. today during the trip)
  useEffect(() => {
    if (dayIndex > 0) sections.current[dayIndex]?.scrollIntoView({ block: 'start' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // keep the active day chip in view
  useEffect(() => {
    const chip = navRef.current?.children[dayIndex] as HTMLElement | undefined
    chip?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }, [dayIndex])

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

  function jump(i: number) {
    jumping.current = true
    setDayIndex(i)
    setMapFilter(days[i].date)
    select(null)
    sections.current[i]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    window.setTimeout(() => { jumping.current = false }, 700)
  }

  async function unschedule(id: string, name: string) {
    const { error } = await supabase.from('places').update({ day: null, time: null }).eq('id', id)
    if (error) toast(errText(error)); else { toast(`${name} moved back to the wishlist`); refresh() }
  }

  return (
    <div className="stack enter">
      <div className="row between end wrap gap">
        <div>
          <div className="eyebrow">{days.length} days · {data.places.filter((p) => p.day).length} plans</div>
          <h2 className="h1">Itinerary</h2>
        </div>
        {canEdit && (
          <div className="row gap wrap">
            <button className="btn sm" onClick={() => setStaySheet('new')}><Icon name="bed" size={15} /> Stay</button>
            <button className="btn sm" onClick={() => { setFlightDate(null); setFlightSheet('new') }}><Icon name="plane" size={15} /> Flight</button>
            <button className="btn sm" onClick={() => setImporting(true)}><Icon name="lists" size={15} /> Import</button>
          </div>
        )}
      </div>

      <div className="day-nav scroll-x" ref={navRef}>
        {days.map((d) => (
          <button key={d.date} className={'day-pill' + (d.index === dayIndex ? ' on' : '')} style={{ ['--day' as string]: dayColor(d.index) }} onClick={() => jump(d.index)} aria-current={d.index === dayIndex ? 'true' : undefined}>
            <span className="small">{d.dow}</span><span className="num">{d.num}</span>
          </button>
        ))}
      </div>

      {days.map((day) => {
        const color = dayColor(day.index)
        const stops = data.places.filter((p) => p.day === day.date).sort((a, b) => minutes(a.time) - minutes(b.time) || a.sort - b.sort)
        const from = baseStay(data.stays, day.date)
        const night = stayForNight(data.stays, day.date)
        const rows: Row[] = stops.map((p) => ({ kind: 'place' as const, p, t: minutes(p.time) }))
        for (const s of data.stays) {
          if (s.check_out === day.date) rows.push({ kind: 'out', s, t: s.check_out_time ? minutes(s.check_out_time) : 600 })
          if (s.check_in === day.date) rows.push({ kind: 'in', s, t: s.check_in_time ? minutes(s.check_in_time) : 900 })
        }
        for (const f of data.flights) {
          if (f.depart_date === day.date) rows.push({ kind: 'dep', f, t: minutes(f.depart_time) === 9999 ? 480 : minutes(f.depart_time) })
          if (f.arrive_date === day.date && (f.arrive_date !== f.depart_date)) rows.push({ kind: 'arr', f, t: minutes(f.arrive_time) === 9999 ? 480 : minutes(f.arrive_time) })
        }
        rows.sort((a, b) => a.t - b.t)
        const city = (night?.address || from?.address || stops.find((s) => s.address)?.address || '').split(',').map((x) => x.trim()).filter((x) => x && !/\d/.test(x)).slice(-2, -1)[0]
        let n = 0
        return (
          <section key={day.date} className="day-sec" data-i={day.index} ref={(el) => { sections.current[day.index] = el }} style={{ ['--day' as string]: color }}>
            <div className="day-head">
              <span className="day-badge">Day {day.index + 1}</span>
              <div className="grow"><div className="b big-text">{day.long}</div>{city && <div className="muted small">{city}</div>}</div>
              {size !== 'desktop' && (stops.some((s) => s.lat != null) || from?.lat != null) && (
                <button className="icon-btn" aria-label={`Day ${day.index + 1} on the map`} onClick={() => { setMapFilter(day.date); go('map') }}><Icon name="map" size={18} /></button>
              )}
            </div>

            {rows.length > 0 ? (
              <div className="timeline">
                {rows.map((r) => {
                  if (r.kind === 'in' || r.kind === 'out') {
                    const t = r.kind === 'in' ? r.s.check_in_time : r.s.check_out_time
                    return (
                      <div className="t-row" key={r.kind + r.s.id}>
                        <div className="t-rail"><span className="t-num stay-num"><Icon name="bed" size={14} stroke={2.2} /></span><span className="t-line" /></div>
                        <button className="card t-card stay-card" onClick={() => (canEdit ? setStaySheet(r.s) : select('stay:' + r.s.id, { showMap: true }))}>
                          <span className="t-main">
                            <span className="small b">{t || (r.kind === 'in' ? 'Check-in' : 'Check-out')}</span>
                            <span className="b block t-name">{r.kind === 'in' ? 'Check in' : 'Check out'} · {r.s.name}</span>
                            {r.s.confirmation && <span className="small block">Confirmation {r.s.confirmation}</span>}
                          </span>
                        </button>
                      </div>
                    )
                  }
                  if (r.kind === 'dep' || r.kind === 'arr') {
                    const t = r.kind === 'dep' ? r.f.depart_time : r.f.arrive_time
                    const same = r.f.arrive_date === r.f.depart_date
                    return (
                      <div className="t-row" key={r.kind + r.f.id}>
                        <div className="t-rail"><span className="t-num stay-num"><Icon name="plane" size={14} stroke={2.2} /></span><span className="t-line" /></div>
                        <button className="card t-card stay-card" onClick={() => canEdit && setFlightSheet(r.f)}>
                          <span className="t-main">
                            <span className="small b">{t || 'Flight'}{r.kind === 'dep' && same && r.f.arrive_time ? ` → lands ${r.f.arrive_time}` : ''}</span>
                            <span className="b block t-name">{r.kind === 'dep' ? 'Fly' : 'Land'} · {flightTitle(r.f)}</span>
                            <span className="small block">{r.f.guest_ids.length ? `${r.f.guest_ids.length === data.guests.length ? 'Everyone' : r.f.guest_ids.map((id) => data.guests.find((g) => g.id === id)?.name).filter(Boolean).join(', ')}` : ''}{r.f.confirmation ? `${r.f.guest_ids.length ? ' · ' : ''}Conf ${r.f.confirmation}` : ''}</span>
                          </span>
                        </button>
                      </div>
                    )
                  }
                  const p = (r as Extract<Row, { kind: 'place' }>).p
                  n += 1
                  const dist = from ? distanceLabel(from, p) : null
                  return (
                    <div className="t-row" key={p.id}>
                      <div className="t-rail"><span className="t-num" style={{ background: color }}>{n}</span><span className="t-line" /></div>
                      <div className="card t-card">
                        <button className="t-main" onClick={() => openPlace(p)}>
                          <span className="muted small b">{p.time || 'Anytime'}</span>
                          <span className="b block t-name">{p.name}</span>
                          <span className="muted small block"><span className="dot" style={{ background: CATS[p.category].color, marginRight: 6 }} />{CATS[p.category].label}{p.address ? ' · ' + p.address.split(',')[0] : ''}</span>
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
              <div className="muted small day-empty">Nothing planned yet.</div>
            )}

            <div className="day-foot">
              {canEdit && <button className="day-add" onClick={() => openAdd({ day: day.date })}><Icon name="plus" size={16} stroke={2.4} /> Add to Day {day.index + 1}</button>}
              {canEdit && <button className="link-btn sm" onClick={() => { setFlightDate(day.date); setFlightSheet('new') }}>+ Flight</button>}
              <span className="grow" />
              {night ? <span className="small muted tonight"><Icon name="bed" size={14} /> {night.name}</span>
                : day.index < days.length - 1 && data.stays.length > 0 ? <span className="small tonight warn">No stay booked tonight</span> : null}
            </div>
          </section>
        )
      })}

      <div className="row gap wrap">
        <button className="btn ghost" onClick={() => go('places')}><Icon name="places" size={16} /> Wishlist{wishlist ? ` · ${wishlist} not planned` : ''}</button>
        <button className="btn ghost" onClick={() => go('discover')}><Icon name="sparkle" size={16} /> Ideas</button>
        <button className="btn ghost" onClick={() => go('travel')}><Icon name="plane" size={16} /> Stays &amp; flights</button>
      </div>

      <StaySheet stay={staySheet} onClose={() => setStaySheet(null)} />
      <FlightSheet flight={flightSheet} defaultDate={flightDate} onClose={() => setFlightSheet(null)} />
      <ImportPlan open={importing} onClose={() => setImporting(false)} />
    </div>
  )
}
