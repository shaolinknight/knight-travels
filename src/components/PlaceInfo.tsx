import { useEffect, useState } from 'react'
import { googlePlaceInfo, hasGoogle, type PlaceInfo } from '../lib/google'
import { Icon } from './bits'

function Stars({ value }: { value: number }) {
  const full = Math.round(value * 2) / 2
  return (
    <span className="stars" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => <span key={i} className={i <= full ? 'on' : i - 0.5 === full ? 'half' : ''}>★</span>)}
    </span>
  )
}

// Photos, rating, hours and reviews from Google for a place.
export default function PlaceInfoView({ placeId, compact, onLoad }: { placeId: string; compact?: boolean; onLoad?: (p: PlaceInfo) => void }) {
  const [info, setInfo] = useState<PlaceInfo | null | undefined>(undefined)
  const [allHours, setAllHours] = useState(false)
  const [open, setOpen] = useState<number | null>(null)

  useEffect(() => {
    if (!hasGoogle()) { setInfo(null); return }
    let live = true
    setInfo(undefined)
    googlePlaceInfo(placeId).then((p) => { if (live) { setInfo(p); if (p) onLoad?.(p) } })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeId])

  if (info === undefined) return <div className="stack-sm"><div className="shim photo-shim" /><div className="shim line-shim" /></div>
  if (!info) return null

  return (
    <div className="pinfo stack-sm">
      {info.photos.length > 0 && (
        <div className={'photos scroll-x' + (compact ? ' small' : '')}>
          {info.photos.slice(0, compact ? 4 : 8).map((ph, i) => (
            <figure key={i} className="photo">
              <img src={ph.url} alt={`${info.name}, photo ${i + 1}`} loading="lazy" />
              {ph.by && <figcaption>{ph.byUrl ? <a href={ph.byUrl} target="_blank" rel="noopener">{ph.by}</a> : ph.by}</figcaption>}
            </figure>
          ))}
        </div>
      )}
      <div className="row gap wrap small">
        {info.rating != null && <span className="row gap"><b>{info.rating.toFixed(1)}</b><Stars value={info.rating} />{info.ratingCount != null && <span className="muted">({info.ratingCount.toLocaleString('en-US')})</span>}</span>}
        {info.price && <span className="muted">· {info.price}</span>}
        {info.typeLabel && <span className="muted">· {info.typeLabel}</span>}
      </div>
      {info.summary && <div className="small">{info.summary}</div>}
      {info.hoursToday && (
        <button className="plain left small" onClick={() => setAllHours(!allHours)} aria-expanded={allHours}>
          <span className="b">Today:</span> {info.hoursToday} {info.hours.length > 1 && <span className="link-txt">{allHours ? 'Hide' : 'All hours'}</span>}
        </button>
      )}
      {allHours && <div className="hours small">{info.hours.map((h) => <div key={h}>{h}</div>)}</div>}
      {!compact && (info.website || info.phone) && (
        <div className="row gap wrap">
          {info.website && <a className="btn sm" href={info.website} target="_blank" rel="noopener">Website</a>}
          {info.phone && <a className="btn sm" href={`tel:${info.phone}`}>Call</a>}
        </div>
      )}
      {!compact && info.reviews.length > 0 && (
        <div className="stack-sm">
          <div className="label">Reviews</div>
          {info.reviews.map((r, i) => (
            <div className="review" key={i}>
              <div className="row gap wrap small">
                <b>{r.authorUrl ? <a href={r.authorUrl} target="_blank" rel="noopener">{r.author}</a> : r.author}</b>
                {r.rating != null && <Stars value={r.rating} />}
                <span className="muted">{r.when}</span>
              </div>
              <div className={'small review-text' + (open === i ? ' open' : '')}>{r.text}</div>
              {r.text.length > 220 && <button className="link-btn sm" onClick={() => setOpen(open === i ? null : i)}>{open === i ? 'Less' : 'More'}</button>}
            </div>
          ))}
          {info.url && <a className="link-btn" href={info.url} target="_blank" rel="noopener">All reviews on Google Maps <Icon name="next" size={14} /></a>}
        </div>
      )}
      <div className="g-attr">Info and photos from Google</div>
    </div>
  )
}
