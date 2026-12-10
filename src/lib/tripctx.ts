import { createContext, useContext } from 'react'
import type { Theme } from './themes'
import type { Day } from './dates'
import type { Guest, Place, SearchResult, TripData } from './types'
import type { Size } from './ui'

export type View = 'plan' | 'map' | 'discover' | 'places' | 'travel' | 'guests' | 'budget' | 'polls' | 'lists' | 'more' | 'settings'

export interface Idea {
  key: string
  name: string
  area: string
  why: string
  tag: string
  category: 'food' | 'activity' | 'sight' | 'nightlife' | 'other'
  lat?: number
  lng?: number
}

export interface TripCtx {
  data: TripData
  theme: Theme
  size: Size
  days: Day[]
  me: Guest | null
  userId: string
  canEdit: boolean
  isOwner: boolean
  view: View
  go: (v: View) => void
  dayIndex: number
  setDayIndex: (i: number) => void
  selectedId: string | null
  select: (id: string | null, opts?: { showMap?: boolean }) => void
  mapFilter: 'all' | string
  setMapFilter: (f: 'all' | string) => void
  ideas: Idea[]
  setIdeas: (ideas: Idea[]) => void
  openAdd: (opts?: { day?: string | null; prefill?: SearchResult | Idea | null }) => void
  openPlace: (p: Place) => void
  openPoi: (placeId: string) => void
  refresh: () => Promise<void>
}

export const TripContext = createContext<TripCtx | null>(null)
export function useTripCtx(): TripCtx {
  const c = useContext(TripContext)
  if (!c) throw new Error('No trip')
  return c
}
