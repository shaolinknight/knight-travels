/* eslint-disable @typescript-eslint/no-explicit-any */
// Google Maps + Places (New). Used when a key is set below; otherwise the app falls back to
// OpenStreetMap. The key is safe in the page: it's locked to this site's address in Google Cloud.
import type { Category, SearchResult } from './types'

export const GOOGLE_MAPS_KEY = (import.meta.env.VITE_GOOGLE_MAPS_KEY as string | undefined) || 'AIzaSyBuVJH9arn18LQjdZVgDLKCl3Lhe3dAyX8'
export const GOOGLE_MAP_ID = (import.meta.env.VITE_GOOGLE_MAP_ID as string | undefined) || 'a10bbb0da30601121df3d115'

// If Google refuses the key on this address (e.g. a preview link the key isn't allowed on),
// fall back to OpenStreetMap for the rest of the visit.
let refused = false
if (typeof window !== 'undefined') {
  ;(window as any).gm_authFailure = () => { refused = true; window.dispatchEvent(new Event('kt-google-refused')) }
}
export const hasGoogle = () => !!GOOGLE_MAPS_KEY && !refused

let loading: Promise<any> | null = null
export function loadGoogle(): Promise<any> {
  if (!GOOGLE_MAPS_KEY) return Promise.reject(new Error('No Google key'))
  const w = window as any
  if (w.google?.maps?.importLibrary) return Promise.resolve(w.google)
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      w.__ktGoogleReady = () => resolve(w.google)
      const s = document.createElement('script')
      s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(GOOGLE_MAPS_KEY)}&v=weekly&loading=async&libraries=places,marker&callback=__ktGoogleReady`
      s.async = true
      s.onerror = () => { loading = null; reject(new Error('Google Maps did not load')) }
      document.head.appendChild(s)
    })
  }
  return loading
}

function categoryFromTypes(types: string[] = []): Category {
  const t = new Set(types)
  if (['bar', 'night_club', 'pub', 'wine_bar', 'cocktail_bar', 'karaoke'].some((x) => t.has(x))) return 'nightlife'
  if (['restaurant', 'cafe', 'bakery', 'food', 'meal_takeaway', 'coffee_shop', 'ice_cream_shop', 'dessert_shop', 'brunch_restaurant', 'fast_food_restaurant', 'food_court', 'market'].some((x) => t.has(x)) || types.some((x) => x.endsWith('_restaurant'))) return 'food'
  if (['lodging', 'hotel', 'resort_hotel', 'hostel', 'bed_and_breakfast', 'campground', 'cottage', 'guest_house', 'inn', 'motel'].some((x) => t.has(x))) return 'stay'
  if (['museum', 'tourist_attraction', 'church', 'place_of_worship', 'historical_landmark', 'monument', 'art_gallery', 'cultural_landmark', 'observation_deck', 'plaza', 'castle', 'palace'].some((x) => t.has(x))) return 'sight'
  if (['park', 'amusement_park', 'zoo', 'aquarium', 'stadium', 'hiking_area', 'beach', 'national_park', 'spa', 'bowling_alley', 'movie_theater', 'performing_arts_theater', 'shopping_mall', 'water_park', 'tour_agency', 'marina', 'ski_resort'].some((x) => t.has(x))) return 'activity'
  return 'other'
}

let session: any = null

export async function googleSuggest(q: string, near?: { lat: number | null; lng: number | null }): Promise<SearchResult[]> {
  const g = await loadGoogle()
  const { AutocompleteSuggestion, AutocompleteSessionToken } = await g.maps.importLibrary('places')
  if (!session) session = new AutocompleteSessionToken()
  const req: any = { input: q, sessionToken: session, language: 'en' }
  if (near && near.lat != null && near.lng != null) req.locationBias = { center: { lat: near.lat, lng: near.lng }, radius: 30000 }
  const { suggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions(req)
  return (suggestions || []).filter((s: any) => s.placePrediction).slice(0, 8).map((s: any) => {
    const p = s.placePrediction
    return {
      key: p.placeId, placeId: p.placeId,
      name: p.mainText?.text || p.text?.text || '', address: p.secondaryText?.text || '',
      lat: NaN, lng: NaN, category: categoryFromTypes(p.types),
    } as SearchResult
  })
}

export async function googleDetails(placeId: string): Promise<SearchResult | null> {
  const g = await loadGoogle()
  const { Place } = await g.maps.importLibrary('places')
  const place = new Place({ id: placeId })
  await place.fetchFields({ fields: ['displayName', 'formattedAddress', 'location', 'types', 'googleMapsURI'] })
  session = null // a pick ends the search session (cheaper billing)
  if (!place.location) return null
  return {
    key: placeId, placeId, name: place.displayName || '', address: place.formattedAddress || '',
    lat: place.location.lat(), lng: place.location.lng(), category: categoryFromTypes(place.types), url: place.googleMapsURI || undefined,
  }
}

export async function googleFind(text: string, near?: { lat: number; lng: number } | null): Promise<SearchResult | null> {
  const g = await loadGoogle()
  const { Place } = await g.maps.importLibrary('places')
  const req: any = { textQuery: text, fields: ['id', 'displayName', 'formattedAddress', 'location', 'types', 'googleMapsURI'], maxResultCount: 1, language: 'en' }
  if (near) req.locationBias = { center: near, radius: 50000 }
  const { places } = await Place.searchByText(req)
  const p = places?.[0]
  if (!p?.location) return null
  return { key: p.id, placeId: p.id, name: p.displayName || text, address: p.formattedAddress || '', lat: p.location.lat(), lng: p.location.lng(), category: categoryFromTypes(p.types), url: p.googleMapsURI || undefined }
}
