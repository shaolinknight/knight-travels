import { useEffect, useMemo, useRef, useState } from 'react'
import { useTrip } from './lib/useTrip'
import { THEMES, applyTheme } from './lib/themes'
import { dateRange, tripDays } from './lib/dates'
import { TripContext, type Idea, type TripCtx, type View } from './lib/tripctx'
import type { Place, SearchResult, Vibe } from './lib/types'
import { useSize } from './lib/ui'
import { Avatar, Icon, Illo, Loader } from './components/bits'
import TripMap from './components/TripMap'
import AddPlace from './components/AddPlace'
import PlaceSheet from './components/PlaceSheet'
import PoiSheet from './components/PoiSheet'
import Plan from './views/Plan'
import Discover from './views/Discover'
import Places from './views/Places'
import Guests from './views/Guests'
import { Lists, More, Polls, Settings } from './views/Extras'
import Budget from './views/Budget'
import Travel from './views/Travel'

const VIEWS: View[] = ['plan', 'map', 'discover', 'places', 'travel', 'guests', 'budget', 'polls', 'lists', 'more', 'settings']
const SIDE: { v: View; label: string; short: string; icon: string }[] = [
  { v: 'plan', label: 'Itinerary', short: 'Plan', icon: 'plan' },
  { v: 'map', label: 'Map', short: 'Map', icon: 'map' },
  { v: 'discover', label: 'Discover', short: 'Ideas', icon: 'discover' },
  { v: 'places', label: 'Wishlist', short: 'Wishlist', icon: 'places' },
  { v: 'travel', label: 'Stays & flights', short: 'Travel', icon: 'plane' },
  { v: 'guests', label: 'Guests & rooms', short: 'Guests', icon: 'guests' },
  { v: 'budget', label: 'Budget', short: 'Budget', icon: 'budget' },
  { v: 'polls', label: 'Polls', short: 'Polls', icon: 'polls' },
  { v: 'lists', label: 'Packing & to-dos', short: 'Lists', icon: 'lists' },
  { v: 'settings', label: 'Trip settings', short: 'Settings', icon: 'settings' },
]
const PHONE_NAV: { v: View; short: string; icon: string }[] = [
  { v: 'plan', short: 'Plan', icon: 'plan' }, { v: 'map', short: 'Map', icon: 'map' }, { v: 'discover', short: 'Ideas', icon: 'discover' },
  { v: 'guests', short: 'Guests', icon: 'guests' }, { v: 'more', short: 'More', icon: 'more' },
]
const MORE_VIEWS: View[] = ['more', 'places', 'travel', 'budget', 'polls', 'lists', 'settings']

export default function TripApp({ tripId, viewParam, userId, navigate }: { tripId: string; viewParam: string | undefined; userId: string; navigate: (p: string, replace?: boolean) => void }) {
  const { data, error, live, pulse, refresh } = useTrip(tripId)
  const size = useSize()
  const root = useRef<HTMLDivElement>(null)
  const view: View = VIEWS.includes(viewParam as View) ? (viewParam as View) : 'plan'
  const [minWait, setMinWait] = useState(true)
  const [dayIndex, setDayIndex] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [mapFilter, setMapFilter] = useState<'all' | string>('all')
  const [ideas, setIdeas] = useState<Idea[]>([])
  const [add, setAdd] = useState<{ open: boolean; day: string | null; prefill: SearchResult | Idea | null }>({ open: false, day: null, prefill: null })
  const [placeId, setPlaceId] = useState<string | null>(null)
  const [poi, setPoi] = useState<string | null>(null)
  const [synced, setSynced] = useState(false)

  // remember the last vibe so the loader matches the trip even before it loads
  const cachedVibe = (localStorage.getItem('kt-vibe:' + tripId) as Vibe) || 'city'
  const theme = THEMES[data?.trip.vibe ?? cachedVibe]
  useEffect(() => { applyTheme(null, theme) }, [theme])
  useEffect(() => { if (data) localStorage.setItem('kt-vibe:' + tripId, data.trip.vibe) }, [data, tripId])
  useEffect(() => { const t = window.setTimeout(() => setMinWait(false), 1300); return () => window.clearTimeout(t) }, [tripId])
  useEffect(() => { if (data) document.title = data.trip.name + ' · Knight Travels' }, [data])
  useEffect(() => {
    if (!pulse) return
    setSynced(true)
    const t = window.setTimeout(() => setSynced(false), 2200)
    return () => window.clearTimeout(t)
  }, [pulse])

  const days = useMemo(() => tripDays(data?.trip.start_date ?? null, data?.trip.end_date ?? null), [data?.trip.start_date, data?.trip.end_date])

  // start on today's day if the trip is happening
  const startedOn = useRef<string | null>(null)
  useEffect(() => {
    if (!data || startedOn.current === tripId) return
    startedOn.current = tripId
    const today = new Date().toISOString().slice(0, 10)
    const i = days.findIndex((d) => d.date === today)
    setDayIndex(i >= 0 ? i : 0)
    setMapFilter(days[i >= 0 ? i : 0]?.date ?? 'all')
  }, [data, days, tripId])

  if (error) {
    return (
      <div className="center-page">
        <div className="stack" style={{ maxWidth: 380, textAlign: 'center' }}>
          <h1 className="h1">Can't open this trip</h1>
          <div className="muted">{error}</div>
          <button className="btn primary" onClick={() => navigate('/')}>Back to my trips</button>
        </div>
      </div>
    )
  }

  if (!data || minWait) return <div ref={root}><Loader theme={theme} title={data ? 'Opening ' + data.trip.name : 'Opening your trip'} /></div>

  const me = data.guests.find((g) => g.user_id === userId) ?? null
  const canEdit = me?.role === 'owner' || me?.role === 'editor'
  const go = (v: View) => { setSelectedId(null); navigate(`/trip/${tripId}/${v}`) }
  const mapSide = size === 'desktop' && (view === 'plan' || view === 'discover' || view === 'places')
  const showMap = view === 'map' || mapSide
  const going = data.guests.filter((g) => g.rsvp === 'going')

  const ctx: TripCtx = {
    data, theme, size, days, me, userId, canEdit, isOwner: me?.role === 'owner',
    view, go, dayIndex: Math.min(dayIndex, Math.max(0, days.length - 1)), setDayIndex,
    selectedId, select: (id, opts) => { setSelectedId(id); if (opts?.showMap && !mapSide && view !== 'map') navigate(`/trip/${tripId}/map`) },
    mapFilter, setMapFilter, ideas, setIdeas,
    openAdd: (o) => setAdd({ open: true, day: o?.day ?? null, prefill: o?.prefill ?? null }),
    openPlace: (p: Place) => setPlaceId(p.id),
    openPoi: (id: string) => setPoi(id),
    refresh,
  }
  const syncLabel = !live ? 'Reconnecting…' : synced ? 'Synced just now' : 'Live on all devices'

  return (
    <TripContext.Provider value={ctx}>
      <div ref={root} className={'app size-' + size + (size === 'phone' ? ' app-col' : ' app-row')}>
        {size !== 'phone' && (
          <aside className={'side' + (size === 'tablet' ? ' rail' : '')}>
            {size === 'desktop' ? (
              <div className="side-head">
                <button className="plain back-trips" onClick={() => navigate('/')}><Icon name="back" size={16} /> All trips</button>
                <Illo theme={theme} height={52} className="side-illo" />
                <h1 className="trip-title">{data.trip.name}</h1>
                <div className="muted small">{dateRange(data.trip.start_date, data.trip.end_date)}{data.trip.destination ? ' · ' + data.trip.destination.split(',')[0] : ''}</div>
              </div>
            ) : (
              <button className="rail-trip" aria-label="All trips" onClick={() => navigate('/')}>{data.trip.name.charAt(0)}</button>
            )}
            <nav className="side-nav" aria-label="Trip sections">
              {SIDE.filter((s) => s.v !== 'settings' || canEdit).map((s) => (
                <button key={s.v} className={'side-item' + (view === s.v ? ' on' : '')} aria-current={view === s.v ? 'page' : undefined} onClick={() => go(s.v)}>
                  <Icon name={s.icon} size={20} /><span>{size === 'desktop' ? s.label : s.short}</span>
                </button>
              ))}
            </nav>
            <div className="grow" />
            {size === 'desktop' && (
              <div className="soon side-soon"><span className="eyebrow">Coming later</span><span className="b small">Trip website</span><span className="muted small">A shareable mini site for the trip.</span></div>
            )}
            <div className="side-foot">
              {size === 'desktop' && <div className="avatars">{going.slice(0, 5).map((g) => <Avatar key={g.id} name={g.name} color={g.color} size={26} ring={theme.surface} />)}</div>}
              <span className="sync"><span className={'live-dot' + (live ? ' pulse' : ' off')} />{size === 'desktop' ? syncLabel : ''}</span>
            </div>
          </aside>
        )}

        {size === 'phone' && (
          <header className="phone-head">
            <div className="row between gap">
              <button className="plain trip-switch" onClick={() => navigate('/')} aria-label="All trips">
                <Icon name="back" size={18} />
                <h1 className="trip-title">{data.trip.name}</h1>
              </button>
              <button className="plain avatars" onClick={() => go('guests')} aria-label="Guests">
                {going.slice(0, 4).map((g) => <Avatar key={g.id} name={g.name} color={g.color} size={28} ring={theme.bg} />)}
              </button>
            </div>
            <div className="row gap muted small">
              <span>{dateRange(data.trip.start_date, data.trip.end_date)}</span>
              <span className="sync push"><span className={'live-dot' + (live ? ' pulse' : ' off')} />{syncLabel}</span>
            </div>
            <Illo theme={theme} height={18} style={{ opacity: .6 }} />
          </header>
        )}

        {view !== 'map' && (
          <main className="main scroll-y">
            <div className="main-inner">
              {!canEdit && <div className="banner">You can view this trip, vote and check things off. Ask the owner for an edit link to change the plan.</div>}
              {size === 'phone' && MORE_VIEWS.includes(view) && view !== 'more' && (
                <button className="plain back-link" onClick={() => go('more')}><Icon name="back" size={18} /> More</button>
              )}
              {view === 'plan' && <Plan />}
              {view === 'discover' && <Discover />}
              {view === 'places' && <Places />}
              {view === 'travel' && <Travel />}
              {view === 'guests' && <Guests />}
              {view === 'budget' && <Budget />}
              {view === 'polls' && <Polls />}
              {view === 'lists' && <Lists />}
              {view === 'more' && <More />}
              {view === 'settings' && <Settings onDeleted={() => navigate('/', true)} />}
            </div>
            {size === 'phone' && (view === 'plan' || view === 'places') && (canEdit || view === 'places') && (
              <button className="fab fixed" aria-label="Add a place" onClick={() => ctx.openAdd({ day: view === 'plan' ? days[ctx.dayIndex]?.date ?? null : null })}>
                <Icon name="plus" size={26} stroke={2.4} />
              </button>
            )}
          </main>
        )}

        {showMap && (
          <section className={'map-panel' + (view === 'map' ? ' full' : ' beside')} aria-label="Map">
            <TripMap />
          </section>
        )}

        {size === 'phone' && (
          <nav className="tabbar" aria-label="Trip sections">
            {PHONE_NAV.map((n) => {
              const on = n.v === 'more' ? MORE_VIEWS.includes(view) : view === n.v
              return (
                <button key={n.v} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined} onClick={() => go(n.v)}>
                  <Icon name={n.icon} size={22} /><span>{n.short}</span>
                </button>
              )
            })}
          </nav>
        )}

        <AddPlace open={add.open} defaultDay={add.day} prefill={add.prefill} onClose={() => setAdd({ open: false, day: null, prefill: null })} />
        <PoiSheet placeId={poi} onClose={() => setPoi(null)} />
        <PlaceSheet place={data.places.find((p) => p.id === placeId) ?? null} onClose={() => setPlaceId(null)} />
      </div>
    </TripContext.Provider>
  )
}
