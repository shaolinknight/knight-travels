import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

export interface Marker {
  id: string
  lat: number
  lng: number
  color: string
  label?: string
  kind: 'place' | 'stay' | 'idea'
  title: string
}

interface Props {
  markers: Marker[]
  route?: [number, number][]
  routeColor?: string
  selectedId?: string | null
  onSelect?: (id: string) => void
  onLongPress?: (lat: number, lng: number) => void
  center?: { lat: number | null; lng: number | null }
  fitKey?: string
}

function icon(m: Marker, selected: boolean): L.DivIcon {
  const s = selected ? ' sel' : ''
  if (m.kind === 'stay') {
    return L.divIcon({ className: '', iconSize: [36, 36], iconAnchor: [18, 18], html: `<div class="mk mk-stay${s}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7v9H3z"/></svg></div>` })
  }
  if (m.kind === 'idea') {
    return L.divIcon({ className: '', iconSize: [24, 24], iconAnchor: [12, 12], html: `<div class="mk mk-idea${s}" style="border-color:${m.color}"></div>` })
  }
  return L.divIcon({ className: '', iconSize: [30, 30], iconAnchor: [15, 15], html: `<div class="mk${s}" style="background:${m.color}">${m.label ?? ''}</div>` })
}

export default function MapView({ markers, route, routeColor, selectedId, onSelect, onLongPress, center, fitKey }: Props) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layer = useRef<L.LayerGroup | null>(null)
  const cb = useRef({ onSelect, onLongPress })
  cb.current = { onSelect, onLongPress }

  useEffect(() => {
    if (!el.current) return
    const m = L.map(el.current, { zoomControl: false, attributionControl: true, tap: true } as L.MapOptions)
    L.control.zoom({ position: 'topright' }).addTo(m)
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      maxZoom: 19, subdomains: 'abcd',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
    }).addTo(m)
    m.on('contextmenu', (e: L.LeafletMouseEvent) => cb.current.onLongPress?.(e.latlng.lat, e.latlng.lng))
    layer.current = L.layerGroup().addTo(m)
    map.current = m
    m.setView([center?.lat ?? 39.5, center?.lng ?? -98.35], center?.lat != null ? 12 : 3)
    const ro = new ResizeObserver(() => m.invalidateSize())
    ro.observe(el.current)
    return () => { ro.disconnect(); m.remove(); map.current = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // draw markers + route
  useEffect(() => {
    const m = map.current, g = layer.current
    if (!m || !g) return
    g.clearLayers()
    if (route && route.length > 1) {
      L.polyline(route, { color: routeColor || '#17324D', weight: 3, dashArray: '6 8', opacity: 0.9 }).addTo(g)
    }
    for (const mk of markers) {
      const marker = L.marker([mk.lat, mk.lng], { icon: icon(mk, mk.id === selectedId), title: mk.title, keyboard: true, zIndexOffset: mk.id === selectedId ? 1000 : mk.kind === 'idea' ? -100 : 0 })
      marker.on('click', () => cb.current.onSelect?.(mk.id))
      marker.addTo(g)
    }
  }, [markers, route, routeColor, selectedId])

  // fit to what's shown when the view changes
  useEffect(() => {
    const m = map.current
    if (!m) return
    const pts = markers.map((x) => [x.lat, x.lng] as [number, number])
    if (pts.length > 1) m.fitBounds(L.latLngBounds(pts), { padding: [50, 50], maxZoom: 15 })
    else if (pts.length === 1) m.setView(pts[0], 14)
    else if (center?.lat != null && center.lng != null) m.setView([center.lat, center.lng], 12)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey])

  // pan to the selected marker
  useEffect(() => {
    const m = map.current
    const mk = markers.find((x) => x.id === selectedId)
    if (m && mk) m.panTo([mk.lat, mk.lng], { animate: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId])

  return <div ref={el} className="leaflet-host" />
}
