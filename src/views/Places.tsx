import { useMemo, useState } from 'react'
import { CATS, PICKABLE_CATS } from '../lib/themes'
import { supabase } from '../lib/supabase'
import { distanceLabel } from '../lib/geo'
import { baseStay } from '../lib/stays'
import { useTripCtx } from '../lib/tripctx'
import type { Category } from '../lib/types'
import { errText, useToast } from '../lib/ui'
import { Empty, Icon } from '../components/bits'

export default function Places() {
  const { data, days, userId, canEdit, openAdd, openPlace, refresh } = useTripCtx()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<Category | 'all'>('all')
  const [onlyOpen, setOnlyOpen] = useState(false)
  const from = baseStay(data.stays, days[0]?.date)

  const list = useMemo(() => {
    const text = q.trim().toLowerCase()
    return data.places
      .filter((p) => (!onlyOpen || !p.day) && (cat === 'all' || p.category === cat) && (!text || p.name.toLowerCase().includes(text) || (p.address || '').toLowerCase().includes(text)))
      .map((p) => {
        const vs = data.votes.filter((v) => v.place_id === p.id)
        const up = vs.filter((v) => v.value > 0).length, down = vs.filter((v) => v.value < 0).length
        const mine = vs.find((v) => v.user_id === userId)?.value ?? 0
        return { p, up, down, mine, score: up - down }
      })
      .sort((a, b) => b.score - a.score || a.p.name.localeCompare(b.p.name))
  }, [data.places, data.votes, q, cat, userId, onlyOpen])

  async function vote(placeId: string, value: number, mine: number) {
    const res = mine === value
      ? await supabase.from('place_votes').delete().eq('place_id', placeId).eq('user_id', userId)
      : await supabase.from('place_votes').upsert({ place_id: placeId, trip_id: data.trip.id, user_id: userId, value })
    if (res.error) toast(errText(res.error)); else refresh()
  }

  return (
    <div className="stack enter">
      <div className="row between end">
        <div><h2 className="h1">Wishlist</h2><div className="muted small">Everything the group might want to do. Vote, then put the winners on a day.</div></div>
        <button className="btn primary pill" onClick={() => openAdd({ day: null })}><Icon name="plus" size={16} /> Add</button>
      </div>
      <label className="search-field">
        <Icon name="search" size={18} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the wishlist" aria-label="Search the wishlist" />
      </label>
      <div className="seg two">
        <button className={!onlyOpen ? 'on' : ''} onClick={() => setOnlyOpen(false)}>Everything</button>
        <button className={onlyOpen ? 'on' : ''} onClick={() => setOnlyOpen(true)}>Not on a day yet</button>
      </div>
      <div className="chips scroll-x">
        <button className={'chip' + (cat === 'all' ? ' on' : '')} onClick={() => setCat('all')}>All</button>
        {PICKABLE_CATS.map((c) => <button key={c} className={'chip' + (cat === c ? ' on' : '')} onClick={() => setCat(c)}><span className="dot" style={{ background: CATS[c].color }} />{CATS[c].label}</button>)}
      </div>
      <div className="muted small">{list.length} {list.length === 1 ? 'place' : 'places'} · most liked first · tap a thumb to vote</div>
      {list.length === 0 && <Empty>{data.places.length ? 'Nothing matches that.' : 'Nothing here yet. Add places anyone might want to go, then vote on them.'}</Empty>}
      <div className="grid-cards">
        {list.map(({ p, up, down, mine }) => {
          const d = days.find((x) => x.date === p.day)
          return (
            <div className="card pad stack-sm" key={p.id}>
              <button className="plain left row gap top" onClick={() => openPlace(p)}>
                <span className="dot lg" style={{ background: CATS[p.category].color, marginTop: 6 }} />
                <span className="grow"><span className="b block">{p.name}</span><span className="muted small">{CATS[p.category].label}{p.address ? ' · ' + p.address.split(',')[0] : ''}</span>{from && distanceLabel(from, p) && <span className="small block dist"><Icon name="home" size={13} /> {distanceLabel(from, p)}</span>}</span>
              </button>
              <div className="row gap wrap">
                <button className={'vote' + (mine > 0 ? ' up' : '')} aria-pressed={mine > 0} aria-label="Thumbs up" onClick={() => vote(p.id, 1, mine)}><Icon name="up" size={15} />{up}</button>
                <button className={'vote' + (mine < 0 ? ' down' : '')} aria-pressed={mine < 0} aria-label="Thumbs down" onClick={() => vote(p.id, -1, mine)}><Icon name="dn" size={15} />{down}</button>
                <span className="grow" />
                {d ? <span className="pill-tag">Day {d.index + 1}{p.time ? ' · ' + p.time : ''}</span>
                  : canEdit && <button className="btn outline sm" onClick={() => openPlace(p)}>+ Add to day</button>}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
