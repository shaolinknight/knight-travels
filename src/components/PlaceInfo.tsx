import { useEffect, useState } from 'react'
import { googlePlaceInfo, hasGoogle, type PlaceInfo } from '../lib/google'
import { Icon } from './bits'

function Stars({ value }: { value: number }) {
  const full = Math.round(value * 2) / 2
  return (
    <span className="stars" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((i) => <span key={i} className={i <= full ? 'on' : i - 0.5 === full ? 'half' : ''}>★</span>)}
    </span>
  )
}

const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return u } }

// Google's details for a place, in our own layout: photos, rating, hours, address, website, phone.
// Reviews stay folded away until someone asks for them.
export default function PlaceInfoView({ placeId, compact, onLoad }: { placeId: string; compact?: boolean; onLoad?: (p: PlaceInfo) => void }) {
  const [info, setInfo] = useState<PlaceInfo | null | undefined>(undefined)
  const [allHours, setAllHours] = useState(false)
  const [showReviews, setShowReviews] = useState(false)
  const [open, setOpen] = useState<number | null>(null)

  useEffect(() => {
    if (!hasGoogle()) { setInfo(null); return }
    let live = true
    setInfo(undefined); setShowReviews(false); setAllHours(false)
    googlePlaceInfo(placeId).then((p) => { if (live) { setInfo(p); if (p) onLoad?.(p) } })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeId])

  if (info === undefined) return <div className="stack-sm"><div className="shim photo-shim" /><div className="shim line-shim" /><div className="shim line-shim" /></div>
  if (!info) return null

  const status = info.closedForGood ? { text: 'Permanently closed', cls: 'closed' }
    : info.openNow === true ? { text: 'Open now', cls: 'open' }
    : info.openNow === false ? { text: 'Closed now', cls: 'closed' } : null

  return (
    <div className="pinfo">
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

      {(info.rating != null || info.typeLabel || info.price) && (
        <div className="pi-head">
          {info.rating != null && <span className="pi-rating"><b>{info.rating.toFixed(1)}</b><Stars value={info.rating} />{info.ratingCount != null && <span className="muted">({info.ratingCount.toLocaleString('en-US')})</span>}</span>}
          {(info.typeLabel || info.price) && <span className="muted">{[info.typeLabel, info.price].filter(Boolean).join(' · ')}</span>}
        </div>
      )}
      {info.summary && <p className="pi-summary">{info.summary}</p>}

      {!compact && (
        <div className="facts">
          {(info.hoursToday || status) && (
            <div className="fact">
              <Icon name="clock" size={18} />
              <div className="grow">
                <button className="plain left fact-main" onClick={() => setAllHours(!allHours)} aria-expanded={allHours} disabled={info.hours.length < 2}>
                  {status && <span className={'status ' + status.cls}>{status.text}</span>}
                  {info.hoursToday && <span>{status ? ' · ' : ''}Today {info.hoursToday}</span>}
                  {info.hours.length > 1 && <Icon name={allHours ? 'updown' : 'down'} size={14} style={{ marginLeft: 4, verticalAlign: -2 }} />}
                </button>
                {allHours && <div className="hours">{info.hours.map((h) => { const [d, ...t] = h.split(': '); return <div key={h} className="row between"><span>{d}</span><span>{t.join(': ')}</span></div> })}</div>}
              </div>
            </div>
          )}
          {info.address && (
            <a className="fact" href={info.url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(info.name + ' ' + info.address)}`} target="_blank" rel="noopener">
              <Icon name="pin" size={18} /><span className="grow">{info.address}</span>
            </a>
          )}
          {info.website && (
            <a className="fact" href={info.website} target="_blank" rel="noopener">
              <Icon name="globe" size={18} /><span className="grow link-txt">{host(info.website)}</span>
            </a>
          )}
          {info.phone && (
            <a className="fact" href={`tel:${info.phone.replace(/[^\d+]/g, '')}`}>
              <Icon name="phone" size={18} /><span className="grow">{info.phone}</span>
            </a>
          )}
        </div>
      )}

      {!compact && info.reviews.length > 0 && (
        <>
          <button className="btn reviews-btn" onClick={() => setShowReviews(!showReviews)} aria-expanded={showReviews}>
            <Icon name="star" size={16} /> {showReviews ? 'Hide reviews' : `Read reviews${info.ratingCount ? ` (${info.ratingCount.toLocaleString('en-US')})` : ''}`}
          </button>
          {showReviews && (
            <div className="stack-sm enter">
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
              {info.url && <a className="link-btn" href={info.url} target="_blank" rel="noopener">See all reviews on Google Maps</a>}
            </div>
          )}
        </>
      )}
      <div className="g-attr">Details from Google</div>
    </div>
  )
}
