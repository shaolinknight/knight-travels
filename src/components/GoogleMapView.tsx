/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef, useState } from 'react'
import { GOOGLE_MAP_ID, loadGoogle } from '../lib/google'
import type { Marker } from './MapView'

interface Props {
  markers: Marker[]
  route?: [number, number][]
  routeColor?: string
  selectedId?: string | null
  onSelect?: (id: string) => void
  onLongPress?: (lat: number, lng: number) => void
  center?: { lat: number | null; lng: number | null }
  fitKey?: string
  onFail?: () => void
  onPoiClick?: (placeId: string) => void
}

function pinEl(m: Marker, selected: boolean): HTMLElement {
  const d = document.createElement('div')
  const sel = selected ? ' sel' : ''
  if (m.kind === 'stay') {
    d.className = 'mk mk-stay' + sel
    d.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7v9H3z"/></svg>'
  } else if (m.kind === 'idea') {
    d.className = 'mk mk-idea' + sel
    d.style.borderColor = m.color
  } else {
    d.className = 'mk' + sel + (m.kind === 'wish' ? ' mk-wish' : '')
    d.style.background = m.color
    d.textContent = m.label ?? ''
  }
  d.style.transform = 'translateY(50%)'
  return d
}

export default function GoogleMapView({ markers, route, routeColor, selectedId, onSelect, onLongPress, center, fitKey, onFail, onPoiClick }: Props) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<any>(null)
  const g = useRef<any>(null)
  const drawn = useRef<any[]>([])
  const line = useRef<any>(null)
  const [ready, setReady] = useState(false)
  const cb = useRef({ onSelect, onLongPress, onPoiClick })
  cb.current = { onSelect, onLongPress, onPoiClick }

  useEffect(() => {
    let cancelled = false
    let press: number | undefined
    loadGoogle().then(async (google) => {
      if (cancelled || !el.current) return
      await google.maps.importLibrary('marker')
      g.current = google
      const m = new google.maps.Map(el.current, {
        mapId: GOOGLE_MAP_ID,
        center: { lat: center?.lat ?? 39.5, lng: center?.lng ?? -98.35 },
        zoom: center?.lat != null ? 12 : 3,
        disableDefaultUI: true, zoomControl: true, fullscreenControl: false, clickableIcons: true,
        gestureHandling: 'greedy',
      })
      const fire = (e: any) => { if (e?.latLng) cb.current.onLongPress?.(e.latLng.lat(), e.latLng.lng()) }
      m.addListener('contextmenu', fire)
      // tapping a restaurant or sight on the map opens our own card instead of Google's bubble
      m.addListener('click', (e: any) => { window.clearTimeout(press); if (e?.placeId) { e.stop(); cb.current.onPoiClick?.(e.placeId) } })
      // press-and-hold on touch screens
      m.addListener('mousedown', (e: any) => { window.clearTimeout(press); press = window.setTimeout(() => fire(e), 650) })
      for (const ev of ['mouseup', 'dragstart', 'zoom_changed']) m.addListener(ev, () => window.clearTimeout(press))
      map.current = m
      setReady(true)
    }).catch(() => onFail?.())
    return () => { cancelled = true; window.clearTimeout(press) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const google = g.current, m = map.current
    if (!ready || !google || !m) return
    for (const d of drawn.current) d.map = null
    drawn.current = []
    if (line.current) { line.current.setMap(null); line.current = null }
    if (route && route.length > 1) {
      line.current = new google.maps.Polyline({
        path: route.map(([lat, lng]) => ({ lat, lng })), map: m, strokeOpacity: 0,
        icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 0.9, strokeColor: routeColor || '#17324D', scale: 3 }, offset: '0', repeat: '14px' }],
      })
    }
    for (const mk of markers) {
      const a = new google.maps.marker.AdvancedMarkerElement({
        map: m, position: { lat: mk.lat, lng: mk.lng }, title: mk.title, content: pinEl(mk, mk.id === selectedId),
        zIndex: mk.id === selectedId ? 1000 : mk.kind === 'idea' ? 1 : 10, gmpClickable: true,
      })
      a.addListener('click', () => cb.current.onSelect?.(mk.id))
      drawn.current.push(a)
    }
  }, [ready, markers, route, routeColor, selectedId])

  useEffect(() => {
    const google = g.current, m = map.current
    if (!ready || !google || !m) return
    if (markers.length > 1) {
      const b = new google.maps.LatLngBounds()
      for (const mk of markers) b.extend({ lat: mk.lat, lng: mk.lng })
      m.fitBounds(b, 60)
      google.maps.event.addListenerOnce(m, 'idle', () => { if (m.getZoom() > 16) m.setZoom(16) })
    } else if (markers.length === 1) { m.setCenter({ lat: markers[0].lat, lng: markers[0].lng }); m.setZoom(15) }
    else if (center?.lat != null && center.lng != null) { m.setCenter({ lat: center.lat, lng: center.lng }); m.setZoom(12) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, fitKey])

  useEffect(() => {
    const m = map.current
    const mk = markers.find((x) => x.id === selectedId)
    if (ready && m && mk) m.panTo({ lat: mk.lat, lng: mk.lng })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, selectedId])

  return <div ref={el} className="leaflet-host gmap-host" />
}
