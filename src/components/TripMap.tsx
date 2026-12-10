import { useEffect, useMemo, useState } from 'react'
import MapView, { type Marker } from './MapView'
import GoogleMapView from './GoogleMapView'
import { CATS, dayColor } from '../lib/themes'
import { minutes } from '../lib/dates'
import { distanceLabel, gmapsLink, reverseGeocode } from '../lib/geo'
import { hasGoogle } from '../lib/google'
import { baseStay } from '../lib/stays'
import { useTripCtx } from '../lib/tripctx'
import { Icon } from './bits'

export default function TripMap() {
  const { data, theme, days, mapFilter, setMapFilter, selectedId, select, ideas, view, canEdit, openAdd, openPlace, openPoi } = useTripCtx()
  const [google, setGoogle] = useState(hasGoogle())
  const [showWish, setShowWish] = useState(true)
  useEffect(() => {
    const off = () => setGoogle(false)
    window.addEventListener('kt-google-refused', off)
    return () => window.removeEventListener('kt-google-refused', off)
  }, [])
  const dayDate = mapFilter === 'all' ? null : mapFilter
  const dayStay = dayDate ? baseStay(data.stays, dayDate) : undefined

  const shown = useMemo(() => {
    const ps = data.places.filter((p) => p.lat != null && p.lng != null)
    if (mapFilter === 'all') return ps.filter((p) => showWish || p.day)
    return ps.filter((p) => p.day === mapFilter).sort((a, b) => minutes(a.time) - minutes(b.time) || a.sort - b.sort)
  }, [data.places, mapFilter, showWish])

  const markers: Marker[] = useMemo(() => {
    // planned stops take their day's color and number; wishlist pins keep the category color
    const order = new Map<string, number>()
    for (const d of days) data.places.filter((p) => p.day === d.date).sort((a, b) => minutes(a.time) - minutes(b.time) || a.sort - b.sort).forEach((p, i) => order.set(p.id, i + 1))
    const out: Marker[] = shown.map((p) => {
      const d = days.find((x) => x.date === p.day)
      return {
        id: p.id, lat: p.lat as number, lng: p.lng as number, color: d ? dayColor(d.index) : CATS[p.category].color,
        label: d ? String(order.get(p.id) ?? '') : '', kind: p.day ? 'place' : 'wish', title: d ? `Day ${d.index + 1}: ${p.name}` : p.name,
      }
    })
    const stays = dayStay ? [dayStay] : data.stays
    for (const s of stays) if (s.lat != null && s.lng != null) out.push({ id: 'stay:' + s.id, lat: s.lat, lng: s.lng, color: theme.ink, kind: 'stay', title: s.name })
    if (view === 'discover') {
      const names = new Set(data.places.map((p) => p.name.toLowerCase()))
      for (const idea of ideas) if (idea.lat != null && idea.lng != null && !names.has(idea.name.toLowerCase())) out.push({ id: 'idea:' + idea.key, lat: idea.lat, lng: idea.lng, color: CATS[idea.category].color, kind: 'idea', title: idea.name })
    }
    return out
  }, [shown, data.stays, data.places, ideas, view, theme.ink, dayStay, days])

  // a day's route starts at the stay
  const route = useMemo(() => {
    if (mapFilter === 'all') return undefined
    const pts = shown.map((p) => [p.lat as number, p.lng as number] as [number, number])
    if (dayStay?.lat != null && dayStay.lng != null && pts.length) pts.unshift([dayStay.lat, dayStay.lng])
    return pts
  }, [shown, mapFilter, dayStay])

  let card: { name: string; sub: string; dist?: string | null; color: string; link: string; action?: { label: string; run: () => void } } | null = null
  if (selectedId?.startsWith('stay:')) {
    const s = data.stays.find((x) => 'stay:' + x.id === selectedId)
    if (s) card = { name: s.name, sub: 'Where you’re staying' + (s.address ? ' · ' + s.address : ''), color: theme.ink, link: gmapsLink(s.name, s.lat, s.lng) }
  } else if (selectedId?.startsWith('idea:')) {
    const idea = ideas.find((x) => 'idea:' + x.key === selectedId)
    if (idea) {
      const from = baseStay(data.stays, days[0]?.date)
      card = { name: idea.name, sub: 'Idea · ' + idea.why, dist: from ? distanceLabel(from, { lat: idea.lat ?? null, lng: idea.lng ?? null }) : null, color: CATS[idea.category].color, link: gmapsLink(idea.name + ' ' + (data.trip.destination || ''), idea.lat, idea.lng), action: { label: canEdit ? 'Add to trip' : 'Add to wishlist', run: () => openAdd({ prefill: idea, day: null }) } }
    }
  } else if (selectedId) {
    const p = data.places.find((x) => x.id === selectedId)
    if (p) {
      const d = days.find((x) => x.date === p.day)
      const from = baseStay(data.stays, p.day ?? dayDate ?? days[0]?.date)
      card = {
        name: p.name, color: CATS[p.category].color, link: p.url || gmapsLink(p.name, p.lat, p.lng),
        sub: CATS[p.category].label + (d ? ` · Day ${d.index + 1}${p.time ? ', ' + p.time : ''}` : ' · on the wishlist'),
        dist: from ? distanceLabel(from, p) : null,
        action: { label: p.google_place_id ? 'Photos & details' : canEdit ? (d ? 'Edit' : 'Add to a day') : 'Details', run: () => openPlace(p) },
      }
    }
  }

  async function dropPin(lat: number, lng: number) {
    const r = await reverseGeocode(lat, lng)
    openAdd({ prefill: r ? { ...r, lat, lng } : { key: 'pin', name: 'Dropped pin', address: '', lat, lng, category: 'other' }, day: canEdit && dayDate ? dayDate : null })
  }

  const fitKey = data.trip.id + '|' + mapFilter + '|' + view + '|' + markers.length
  return (
    <div className="trip-map">
      <div className="chips scroll-x map-chips">
        <button className={'chip' + (mapFilter === 'all' ? ' on' : '')} onClick={() => { setMapFilter('all'); select(null) }}>Everything</button>
        {days.map((d) => (
          <button key={d.date} className={'chip' + (mapFilter === d.date ? ' on' : '')} onClick={() => { setMapFilter(d.date); select(null) }}>Day {d.index + 1}</button>
        ))}
      </div>
      <div className="map-box">
        {google
          ? <GoogleMapView markers={markers} route={route} routeColor={theme.accent} selectedId={selectedId} onSelect={(id) => select(id)} onLongPress={dropPin} center={{ lat: data.trip.lat, lng: data.trip.lng }} fitKey={fitKey} onFail={() => setGoogle(false)} onPoiClick={(id) => { select(null); openPoi(id) }} />
          : <MapView markers={markers} route={route} routeColor={theme.accent} selectedId={selectedId} onSelect={(id) => select(id)} onLongPress={dropPin} center={{ lat: data.trip.lat, lng: data.trip.lng }} fitKey={fitKey} />}
        {mapFilter === 'all' && days.length > 0 && (
          <div className="day-legend">{days.map((d) => <span key={d.date} style={{ background: dayColor(d.index) }} title={`Day ${d.index + 1}`}>{d.index + 1}</span>)}</div>
        )}
        {mapFilter === 'all' && (
          <button className={'map-toggle' + (showWish ? ' on' : '')} aria-pressed={showWish} onClick={() => setShowWish(!showWish)}>
            <span className="mk-wish-dot" /> Wishlist {showWish ? 'shown' : 'hidden'}
          </button>
        )}
        <button className="fab" aria-label="Add a place" onClick={() => openAdd({ day: canEdit && dayDate ? dayDate : null })}>
          <Icon name="plus" size={24} stroke={2.4} />
        </button>
        {card && (
          <div className="map-card enter">
            <div className="row gap top">
              <span className="dot lg" style={{ background: card.color, marginTop: 5 }} />
              <div className="grow">
                <div className="b">{card.name}</div>
                <div className="muted small">{card.sub}</div>
                {card.dist && <div className="small b dist"><Icon name="home" size={13} /> {card.dist}</div>}
              </div>
              <button className="icon-btn sm" aria-label="Close" onClick={() => select(null)}><Icon name="close" size={16} /></button>
            </div>
            <div className="row gap">
              {card.action && <button className="btn primary grow" onClick={card.action.run}>{card.action.label}</button>}
              <a className="btn grow" href={card.link} target="_blank" rel="noopener">Google Maps</a>
            </div>
          </div>
        )}
        {!card && <div className="map-hint">{google ? 'Tap any place on the map for photos and reviews' : 'Press and hold the map to drop a pin'}</div>}
      </div>
    </div>
  )
}
