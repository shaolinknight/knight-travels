import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import type { TripData } from './types'

const TABLES = ['guests', 'places', 'place_votes', 'stays', 'rooms', 'beds', 'bed_assignments', 'expenses', 'polls', 'poll_options', 'poll_votes', 'list_items', 'budget_lines', 'flights'] as const
export const TRIP_COLUMNS = 'id,name,destination,lat,lng,start_date,end_date,vibe,created_by,created_at,headcount,region_codes'

async function loadTrip(id: string): Promise<TripData> {
  const q = (t: string) => supabase.from(t).select('*').eq('trip_id', id)
  const [trip, guests, places, votes, stays, rooms, beds, assignments, expenses, polls, options, pollVotes, items, budget, flights] = await Promise.all([
    supabase.from('trips').select(TRIP_COLUMNS).eq('id', id).maybeSingle(),
    q('guests').order('created_at'),
    q('places').order('created_at'),
    supabase.from('place_votes').select('place_id,user_id,value').eq('trip_id', id),
    q('stays').order('created_at'),
    q('rooms').order('sort'),
    q('beds').order('sort'),
    q('bed_assignments'),
    q('expenses').order('created_at'),
    q('polls').order('created_at'),
    q('poll_options').order('sort'),
    supabase.from('poll_votes').select('poll_id,option_id,user_id').eq('trip_id', id),
    q('list_items').order('created_at'),
    q('budget_lines').order('sort'),
    q('flights').order('depart_date'),
  ])
  const err = [trip, guests, places, votes, stays, rooms, beds, assignments, expenses, polls, options, pollVotes, items, budget, flights].find((r) => r.error)
  if (err?.error) throw new Error(err.error.message)
  if (!trip.data) throw new Error('This trip was not found, or you are not on it.')
  return {
    trip: trip.data as TripData['trip'],
    guests: guests.data ?? [], places: places.data ?? [], votes: votes.data ?? [], stays: stays.data ?? [],
    rooms: rooms.data ?? [], beds: beds.data ?? [], assignments: assignments.data ?? [],
    expenses: (expenses.data ?? []).map((e) => ({ ...e, amount: Number(e.amount) })),
    polls: polls.data ?? [], options: options.data ?? [], pollVotes: pollVotes.data ?? [], items: items.data ?? [],
    budget: (budget.data ?? []).map((b) => ({ ...b, amount: Number(b.amount) })),
    flights: (flights.data ?? []).map((f) => ({ ...f, cost: f.cost == null ? null : Number(f.cost) })),
  } as TripData
}

export function useTrip(id: string) {
  const [data, setData] = useState<TripData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [live, setLive] = useState(false)
  const [pulse, setPulse] = useState(0)
  const timer = useRef<number | undefined>(undefined)
  const alive = useRef(true)

  const refresh = useCallback(async () => {
    try {
      const d = await loadTrip(id)
      if (alive.current) { setData(d); setError(null) }
    } catch (e) {
      if (alive.current) setError(e instanceof Error ? e.message : String(e))
    }
  }, [id])

  useEffect(() => {
    alive.current = true
    setData(null)
    setError(null)
    refresh()
    const ch = supabase.channel('trip-' + id)
    for (const t of TABLES) {
      ch.on('postgres_changes', { event: '*', schema: 'public', table: t, filter: `trip_id=eq.${id}` }, () => {
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => { refresh(); setPulse((p) => p + 1) }, 250)
      })
    }
    ch.subscribe((status) => setLive(status === 'SUBSCRIBED'))
    const onFocus = () => refresh()
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      alive.current = false
      window.clearTimeout(timer.current)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
      supabase.removeChannel(ch)
    }
  }, [id, refresh])

  return { data, error, live, pulse, refresh }
}
