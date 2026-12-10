export type Vibe = 'city' | 'beach' | 'woods' | 'desert'
export type Role = 'owner' | 'editor' | 'viewer'
export type Rsvp = 'going' | 'maybe' | 'invited' | 'no'
export type Category = 'food' | 'activity' | 'sight' | 'nightlife' | 'stay' | 'other'

export interface Trip {
  id: string
  name: string
  destination: string | null
  lat: number | null
  lng: number | null
  start_date: string | null
  end_date: string | null
  vibe: Vibe
  created_by: string | null
  created_at?: string
  headcount?: number | null
  region_codes?: string[]
}

export interface Guest {
  id: string
  trip_id: string
  user_id: string | null
  name: string
  email: string | null
  phone: string | null
  role: Role
  rsvp: Rsvp
  arrive: string | null
  leave: string | null
  travel: string | null
  color: string | null
  placeholder?: boolean
}

export interface Place {
  id: string
  trip_id: string
  name: string
  address: string | null
  lat: number | null
  lng: number | null
  category: Category
  notes: string | null
  url: string | null
  day: string | null
  time: string | null
  sort: number
  added_by: string | null
  created_at: string
  google_place_id?: string | null
}

export interface PlaceVote { place_id: string; user_id: string; value: number }

export interface Stay {
  id: string
  trip_id: string
  name: string
  address: string | null
  lat: number | null
  lng: number | null
  check_in: string | null
  check_in_time: string | null
  check_out: string | null
  check_out_time: string | null
  confirmation: string | null
  cost: number | null
  link: string | null
  notes: string | null
}

export interface Flight {
  id: string
  trip_id: string
  airline: string | null
  flight_number: string | null
  from_airport: string | null
  to_airport: string | null
  depart_date: string | null
  depart_time: string | null
  arrive_date: string | null
  arrive_time: string | null
  confirmation: string | null
  cost: number | null
  cost_per_person: boolean
  notes: string | null
  guest_ids: string[]
}

export interface Room { id: string; trip_id: string; stay_id: string; name: string; sort: number }
export interface Bed { id: string; trip_id: string; room_id: string; kind: string; capacity: number; sort: number }
export interface BedAssignment { guest_id: string; bed_id: string; trip_id: string }
export interface Expense { id: string; trip_id: string; what: string; amount: number; paid_by: string | null; category: string | null; created_at: string }
export type Basis = 'total' | 'per_person' | 'per_night' | 'per_person_day' | 'per_day'
export interface BudgetLine { id: string; trip_id: string; category: string; label: string | null; amount: number; basis: Basis; sort: number }
export interface Poll { id: string; trip_id: string; question: string; created_by: string | null; created_at: string }
export interface PollOption { id: string; poll_id: string; trip_id: string; label: string; sort: number }
export interface PollVote { poll_id: string; option_id: string; user_id: string }
export interface ListItem { id: string; trip_id: string; list: 'packing' | 'todo'; text: string; assignee: string | null; done: boolean; created_at: string }

export interface TripData {
  trip: Trip
  guests: Guest[]
  places: Place[]
  votes: PlaceVote[]
  stays: Stay[]
  rooms: Room[]
  beds: Bed[]
  assignments: BedAssignment[]
  expenses: Expense[]
  polls: Poll[]
  options: PollOption[]
  pollVotes: PollVote[]
  items: ListItem[]
  budget: BudgetLine[]
  flights: Flight[]
}

export interface SearchResult {
  key: string
  name: string
  address: string
  lat: number
  lng: number
  category: Category
  placeId?: string
  url?: string
  distanceM?: number
  countryCode?: string
}
