import { useEffect, useState } from 'react'
import { distanceLabel } from '../lib/geo'
import type { PlaceInfo } from '../lib/google'
import { baseStay } from '../lib/stays'
import { useTripCtx } from '../lib/tripctx'
import { Icon, Sheet } from './bits'
import PlaceInfoView from './PlaceInfo'

// Opens when someone taps a restaurant, shop or sight on the Google map.
export default function PoiSheet({ placeId, onClose }: { placeId: string | null; onClose: () => void }) {
  const { data, days, size, canEdit, openAdd, openPlace, mapFilter } = useTripCtx()
  const [info, setInfo] = useState<PlaceInfo | null>(null)
  useEffect(() => { setInfo(null) }, [placeId])
  if (!placeId) return null

  const existing = data.places.find((p) => p.google_place_id === placeId || (info && p.name.toLowerCase() === info.name.toLowerCase()))
  const dayDate = mapFilter !== 'all' ? mapFilter : null
  const from = baseStay(data.stays, dayDate ?? days[0]?.date)
  const dist = info && from ? distanceLabel(from, info) : null
  const day = days.find((d) => d.date === dayDate)

  function add() {
    if (!info) return
    openAdd({ prefill: { key: info.id, placeId: info.id, name: info.name, address: info.address, lat: info.lat ?? NaN, lng: info.lng ?? NaN, category: info.category === 'stay' ? 'other' : info.category, url: info.url }, day: canEdit ? dayDate : null })
    onClose()
  }

  return (
    <Sheet open size={size} onClose={onClose} title={info?.name || 'Loading…'} tall>
      <div className="stack">
        {info && <div className="muted small">{info.address}</div>}
        {dist && <div className="small b dist"><Icon name="home" size={13} /> {dist} from {from?.name}</div>}
        <div className="row gap">
          {existing ? (
            <button className="btn primary grow" onClick={() => { openPlace(existing); onClose() }}>Already in your trip · Open</button>
          ) : (
            <button className="btn primary grow" disabled={!info} onClick={add}>
              <Icon name="plus" size={16} /> {canEdit ? (day ? `Add to Day ${day.index + 1}` : 'Add to the trip') : 'Add to wishlist'}
            </button>
          )}
          {info?.url && <a className="btn" href={info.url} target="_blank" rel="noopener">Google Maps</a>}
        </div>
        <PlaceInfoView placeId={placeId} onLoad={setInfo} />
      </div>
    </Sheet>
  )
}
