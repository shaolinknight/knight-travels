import type { Category, SearchResult } from './types'
import { googleDetails, googleFind, googleSuggest, hasGoogle, type SuggestOpts } from './google'

// Free place search from OpenStreetMap data (Photon by Komoot). Swap for Google Places later.
const PHOTON = 'https://photon.komoot.io'

interface PhotonFeature {
  geometry: { coordinates: [number, number] }
  properties: {
    osm_id?: number; osm_key?: string; osm_value?: string; name?: string; housenumber?: string; street?: string
    city?: string; district?: string; locality?: string; state?: string; country?: string; type?: string
  }
}

function category(key?: string, value?: string): Category {
  const v = value || ''
  if (key === 'amenity' && ['restaurant', 'cafe', 'fast_food', 'food_court', 'ice_cream', 'bakery'].includes(v)) return 'food'
  if (key === 'shop' && ['bakery', 'pastry', 'deli', 'confectionery', 'coffee'].includes(v)) return 'food'
  if (key === 'amenity' && ['bar', 'pub', 'nightclub', 'biergarten'].includes(v)) return 'nightlife'
  if (key === 'tourism' && ['attraction', 'museum', 'viewpoint', 'artwork', 'gallery', 'zoo', 'aquarium', 'theme_park'].includes(v)) return v === 'zoo' || v === 'aquarium' || v === 'theme_park' ? 'activity' : 'sight'
  if (key === 'historic') return 'sight'
  if (key === 'leisure' || key === 'natural' || key === 'sport') return 'activity'
  if (key === 'tourism' && ['hotel', 'hostel', 'guest_house', 'apartment', 'motel', 'chalet', 'camp_site'].includes(v)) return 'stay'
  if (key === 'amenity' && ['theatre', 'cinema', 'arts_centre'].includes(v)) return 'activity'
  return 'other'
}

function toResult(f: PhotonFeature): SearchResult {
  const p = f.properties
  const street = [p.housenumber, p.street].filter(Boolean).join(' ')
  const area = [p.district || p.locality, p.city, p.state, p.country].filter(Boolean)
  const name = p.name || street || p.city || 'Dropped pin'
  const address = [street, ...area].filter((x, i, a) => x && x !== name && a.indexOf(x) === i).slice(0, 3).join(', ')
  return {
    key: `${p.osm_key}-${p.osm_id}-${f.geometry.coordinates.join(',')}`,
    name, address, lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1],
    category: category(p.osm_key, p.osm_value),
  }
}

async function photonSearch(q: string, near?: { lat: number | null; lng: number | null }, signal?: AbortSignal, opts?: { cities?: boolean }): Promise<SearchResult[]> {
  const u = new URL(PHOTON + '/api/')
  u.searchParams.set('q', q)
  u.searchParams.set('limit', '8')
  u.searchParams.set('lang', 'en')
  if (near && near.lat != null && near.lng != null) {
    u.searchParams.set('lat', String(near.lat))
    u.searchParams.set('lon', String(near.lng))
    u.searchParams.set('location_bias_scale', '0.4')
  }
  if (opts?.cities) {
    for (const t of ['city', 'state', 'country', 'district', 'county', 'locality']) u.searchParams.append('layer', t)
  }
  const r = await fetch(u.toString(), { signal })
  if (!r.ok) throw new Error('Search is not answering right now')
  const j = (await r.json()) as { features: PhotonFeature[] }
  return j.features.map(toResult)
}

export async function reverseGeocode(lat: number, lng: number): Promise<SearchResult | null> {
  const u = new URL(PHOTON + '/reverse')
  u.searchParams.set('lat', String(lat))
  u.searchParams.set('lon', String(lng))
  u.searchParams.set('lang', 'en')
  try {
    const r = await fetch(u.toString())
    const j = (await r.json()) as { features: PhotonFeature[] }
    if (!j.features?.length) return null
    const res = toResult(j.features[0])
    return { ...res, lat, lng }
  } catch {
    return null
  }
}

export function gmapsLink(name: string, lat?: number | null, lng?: number | null): string {
  const q = lat != null && lng != null ? `${name} ${lat},${lng}` : name
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q)
}

// Search as you type: Google when a key is set, otherwise OpenStreetMap (Photon).
export async function searchPlaces(q: string, o: SuggestOpts & { signal?: AbortSignal } = {}): Promise<SearchResult[]> {
  if (hasGoogle()) {
    try { return await googleSuggest(q, o) } catch { /* fall back below */ }
  }
  return photonSearch(q, o.near ?? undefined, o.signal, { cities: o.cities })
}

// Google suggestions arrive without coordinates; this fills them in.
export async function resolvePlace(r: SearchResult): Promise<SearchResult> {
  if (!Number.isNaN(r.lat) || !r.placeId) return r
  const d = await googleDetails(r.placeId)
  return d ? { ...d, category: d.category === 'other' ? r.category : d.category } : r
}

// Find one place by name (used for ideas and imports).
export async function findPlace(text: string, near?: { lat: number; lng: number } | null, maxKm = 120, regions?: string[]): Promise<SearchResult | null> {
  if (hasGoogle()) {
    try { const r = await googleFind(text, near, regions); if (r && (!near || km(near, r) < maxKm)) return r } catch { /* fall back */ }
  }
  try {
    const res = await photonSearch(text, near ?? undefined)
    return res.find((h) => !near || km(near, h) < maxKm) ?? null
  } catch { return null }
}

export function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = 6371, dLat = ((b.lat - a.lat) * Math.PI) / 180, dLng = ((b.lng - a.lng) * Math.PI) / 180
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2
  return 2 * r * Math.asin(Math.sqrt(x))
}

// "0.6 mi · 13 min walk" — straight-line distance, so walk times are a rough guide.
export function distanceLabel(a: { lat: number | null; lng: number | null }, b: { lat: number | null; lng: number | null }): string | null {
  if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) return null
  const mi = km({ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng }) * 0.621371 * 1.25
  if (mi < 0.1) return 'right by your stay'
  if (mi <= 2) return `${mi.toFixed(1)} mi · ${Math.max(1, Math.round((mi / 3) * 60))} min walk`
  if (mi <= 60) return `${mi < 10 ? mi.toFixed(1) : Math.round(mi)} mi · ~${Math.max(5, Math.round((mi / 25) * 60))} min drive`
  return `${Math.round(mi)} mi away`
}

export function milesLabel(m?: number): string {
  if (m == null) return ''
  const mi = m / 1609.34
  return mi < 0.1 ? 'nearby' : mi < 10 ? `${mi.toFixed(1)} mi` : `${Math.round(mi)} mi`
}

export function regionName(code: string): string {
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code.toUpperCase()) || code } catch { return code }
}
