import type { Category, SearchResult } from './types'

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

export async function searchPlaces(q: string, near?: { lat: number | null; lng: number | null }, signal?: AbortSignal, opts?: { cities?: boolean }): Promise<SearchResult[]> {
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
