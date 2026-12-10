import { useMemo } from 'react'
import MapView, { type Marker } from './MapView'
import { CATS } from '../lib/themes'
import { minutes } from '../lib/dates'
import { gmapsLink, reverseGeocode } from '../lib/geo'
import { useTripCtx } from '../lib/tripctx'
import { Icon } from './bits'

export default function TripMap() {
  const { data, theme, days, mapFilter, setMapFilter, selectedId, select, ideas, view, canEdit, openAdd, openPlace } = useTripCtx()

  const shown = useMemo(() => {
    const ps = data.places.filter((p) => p.lat != null && p.lng != null)
    if (mapFilter === 'all') return ps
    return ps.filter((p) => p.day === mapFilter).sort((a, b) => minutes(a.time) - minutes(b.time) || a.sort - b.sort)
  }, [data.places, mapFilter])

  const markers: Marker[] = useMemo(() => {
    const out: Marker[] = shown.map((p, i) => ({
      id: p.id, lat: p.lat as number, lng: p.lng as number, color: CATS[p.category].color,
      label: mapFilter === 'all' ? '' : String(i + 1), kind: 'place', title: p.name,
    }))
    for (const s of data.stays) if (s.lat != null && s.lng != null) out.push({ id: 'stay:' + s.id, lat: s.lat, lng: s.lng, color: theme.ink, kind: 'stay', title: s.name })
    if (view === 'discover') {
      const names = new Set(data.places.map((p) => p.name.toLowerCase()))
      for (const idea of ideas) if (idea.lat != null && idea.lng != null && !names.has(idea.name.toLowerCase())) out.push({ id: 'idea:' + idea.key, lat: idea.lat, lng: idea.lng, color: CATS[idea.category].color, kind: 'idea', title: idea.name })
    }
    return out
  }, [shown, data.stays, data.places, ideas, view, mapFilter, theme.ink])

  const route = mapFilter === 'all' ? undefined : shown.map((p) => [p.lat as number, p.lng as number] as [number, number])

  // selected card
  let card: { name: string; sub: string; color: string; link: string; action?: { label: string; run: () => void } } | null = null
  if (selectedId?.startsWith('stay:')) {
    const s = data.stays.find((x) => 'stay:' + x.id === selectedId)
    if (s) card = { name: s.name, sub: 'Where you’re staying' + (s.address ? ' · ' + s.address : ''), color: theme.ink, link: gmapsLink(s.name, s.lat, s.lng) }
  } else if (selectedId?.startsWith('idea:')) {
    const idea = ideas.find((x) => 'idea:' + x.key === selectedId)
    if (idea) card = { name: idea.name, sub: 'Idea · ' + idea.why, color: CATS[idea.category].color, link: gmapsLink(idea.name + ' ' + (data.trip.destination || ''), idea.lat, idea.lng), action: canEdit ? { label: 'Add to trip', run: () => openAdd({ prefill: idea, day: null }) } : undefined }
  } else if (selectedId) {
    const p = data.places.find((x) => x.id === selectedId)
    if (p) {
      const d = days.find((x) => x.date === p.day)
      card = { name: p.name, sub: CATS[p.category].label + (d ? ` · Day ${d.index + 1}${p.time ? ', ' + p.time : ''}` : ' · not on a day yet'), color: CATS[p.category].color, link: gmapsLink(p.name, p.lat, p.lng), action: { label: canEdit ? (d ? 'Edit' : 'Add to a day') : 'Details', run: () => openPlace(p) } }
    }
  }

  async function dropPin(lat: number, lng: number) {
    if (!canEdit) return
    const r = await reverseGeocode(lat, lng)
    openAdd({ prefill: r ? { ...r, lat, lng } : { key: 'pin', name: 'Dropped pin', address: '', lat, lng, category: 'other' }, day: typeof mapFilter === 'string' && mapFilter !== 'all' ? mapFilter : null })
  }

  return (
    <div className="trip-map">
      <div className="chips scroll-x map-chips">
        <button className={'chip' + (mapFilter === 'all' ? ' on' : '')} onClick={() => { setMapFilter('all'); select(null) }}>All places</button>
        {days.map((d) => (
          <button key={d.date} className={'chip' + (mapFilter === d.date ? ' on' : '')} onClick={() => { setMapFilter(d.date); select(null) }}>Day {d.index + 1}</button>
        ))}
      </div>
      <div className="map-box">
        <MapView
          markers={markers} route={route} routeColor={theme.accent} selectedId={selectedId}
          onSelect={(id) => select(id)} onLongPress={dropPin}
          center={{ lat: data.trip.lat, lng: data.trip.lng }}
          fitKey={data.trip.id + '|' + mapFilter + '|' + view + '|' + markers.length}
        />
        {canEdit && (
          <button className="fab" aria-label="Add a place" onClick={() => openAdd({ day: mapFilter === 'all' ? null : mapFilter })}>
            <Icon name="plus" size={24} stroke={2.4} />
          </button>
        )}
        {card && (
          <div className="map-card enter">
            <div className="row gap top">
              <span className="dot lg" style={{ background: card.color, marginTop: 5 }} />
              <div className="grow"><div className="b">{card.name}</div><div className="muted small">{card.sub}</div></div>
              <button className="icon-btn sm" aria-label="Close" onClick={() => select(null)}><Icon name="close" size={16} /></button>
            </div>
            <div className="row gap">
              {card.action && <button className="btn primary grow" onClick={card.action.run}>{card.action.label}</button>}
              <a className="btn grow" href={card.link} target="_blank" rel="noopener">Google Maps</a>
            </div>
          </div>
        )}
        {!card && canEdit && <div className="map-hint">Press and hold the map to drop a pin</div>}
      </div>
    </div>
  )
}
