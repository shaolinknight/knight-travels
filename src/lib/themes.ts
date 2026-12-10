import type { Category, Vibe } from './types'

export interface Theme {
  key: Vibe
  label: string
  bg: string
  surface: string
  sunk: string
  line: string
  ink: string
  muted: string
  accent: string
  soft: string
  softInk: string
  font: string
  tiles: string
  illo: { d: string; fill: string }[]
  messages: string[]
}

export const THEMES: Record<Vibe, Theme> = {
  city: {
    key: 'city', label: 'City', bg: '#F5F3EF', surface: '#FFFFFF', sunk: '#EEE9E0', line: '#E2DBD0', ink: '#1B2430', muted: '#5B6472',
    accent: '#17324D', soft: '#E4ECF4', softInk: '#17324D', font: "'Bricolage Grotesque'", tiles: 'saturate(.85)',
    illo: [{ d: 'M0 64V40h18V28h14v36zM34 64V18h16v46zM52 64V34h12V24h10v40zM76 64V30h20v34zM98 64V12h6V6h4v6h6v52zM116 64V38h22v26zM140 64V26h14v38zM156 64V44h30v20zM188 64V22h16v42zM206 64V36h34v28z', fill: '#C3CFDC' }],
    messages: ['Mapping the best rooftops…', 'Learning the metro lines…', 'Finding the late-night spots…', 'Saving you a table…'],
  },
  beach: {
    key: 'beach', label: 'Beach', bg: '#FBF7EF', surface: '#FFFFFF', sunk: '#F3EBDB', line: '#E8DDC8', ink: '#1F2B2D', muted: '#55625F',
    accent: '#0D6A70', soft: '#DCEFEC', softInk: '#0B585D', font: "'Young Serif'", tiles: 'saturate(1.15) hue-rotate(-6deg)',
    illo: [
      { d: 'M190 30a14 14 0 1028 0 14 14 0 10-28 0z', fill: '#F2C57C' },
      { d: 'M0 44q15-8 30 0t30 0 30 0 30 0 30 0 30 0 30 0 30 0V64H0z', fill: '#A8DBDD' },
      { d: 'M0 53q15-6 30 0t30 0 30 0 30 0 30 0 30 0 30 0 30 0V64H0z', fill: '#5FB5BC' },
    ],
    messages: ['Applying sunscreen…', 'Checking the tide charts…', 'Chilling the coconuts…', 'Finding the best beach chairs…'],
  },
  woods: {
    key: 'woods', label: 'Woods', bg: '#F3F2EA', surface: '#FFFFFF', sunk: '#E8E7DB', line: '#DCDACA', ink: '#1E261F', muted: '#56604F',
    accent: '#2F5D3A', soft: '#E0EADB', softInk: '#244A2D', font: "'Fraunces'", tiles: 'saturate(.9) sepia(.12)',
    illo: [
      { d: 'M20 64L34 20 48 64zM44 64L62 8 80 64zM76 64L88 30 100 64zM108 64L128 12 148 64zM140 64L154 26 168 64zM168 64L190 6 212 64zM204 64L218 28 232 64z', fill: '#9DBB95' },
      { d: 'M0 60h240v4H0z', fill: '#7E9B76' },
    ],
    messages: ['Gathering firewood…', 'Following the trail markers…', 'Roasting marshmallows…', 'Spotting the moose…'],
  },
  desert: {
    key: 'desert', label: 'Desert', bg: '#FBF4EC', surface: '#FFFFFF', sunk: '#F3E4D4', line: '#EAD6C2', ink: '#2A1E18', muted: '#6A574B',
    accent: '#9A3B1E', soft: '#F7E1D3', softInk: '#7E2F17', font: "'Syne'", tiles: 'sepia(.25) saturate(1.1)',
    illo: [
      { d: 'M36 22a12 12 0 1024 0 12 12 0 10-24 0z', fill: '#F2B57C' },
      { d: 'M0 64V44h20l8-10h40l8 10h30v20zM120 64V36l10-6h50l10 6v28zM196 64V48h12l6-6h22v22z', fill: '#D79A76' },
    ],
    messages: ['Filling the water bottles…', 'Chasing golden hour…', 'Counting canyon walls…', 'Packing extra snacks…'],
  },
}

const HINTS: [Vibe, string[]][] = [
  ['beach', ['beach', 'tulum', 'cancun', 'cabo', 'hawaii', 'maui', 'oahu', 'kauai', 'island', 'bahamas', 'caribbean', 'puerto rico', 'costa rica', 'bali', 'miami', 'san diego', 'florida', 'keys', 'outer banks', 'coast', 'bay', 'playa', 'punta', 'santorini', 'mykonos', 'amalfi', 'phuket', 'maldives', 'fiji', 'aruba', 'jamaica', 'cozumel', 'myrtle', 'destin', 'laguna', 'malibu', 'honolulu', 'kona', 'lake havasu']],
  ['desert', ['zion', 'moab', 'arches', 'canyon', 'sedona', 'vegas', 'las vegas', 'phoenix', 'scottsdale', 'tucson', 'palm springs', 'joshua tree', 'death valley', 'st. george', 'st george', 'bryce', 'monument valley', 'page', 'santa fe', 'albuquerque', 'marrakech', 'dubai', 'sahara', 'utah', 'arizona', 'nevada', 'new mexico', 'capitol reef', 'escalante']],
  ['woods', ['yellowstone', 'yosemite', 'glacier', 'tahoe', 'cabin', 'forest', 'park city', 'jackson', 'teton', 'banff', 'jasper', 'whistler', 'aspen', 'vail', 'breckenridge', 'big sky', 'olympic', 'redwood', 'smoky', 'smokies', 'gatlinburg', 'adirondack', 'vermont', 'maine', 'montana', 'idaho', 'oregon', 'washington', 'alaska', 'island park', 'bear lake', 'sun valley', 'mountain', 'lodge', 'national park', 'mt.', 'mount']],
]

export function guessVibe(destination: string | null | undefined): Vibe {
  const d = (destination || '').toLowerCase()
  if (!d) return 'city'
  for (const [vibe, words] of HINTS) if (words.some((w) => d.includes(w))) return vibe
  return 'city'
}

export const CATS: Record<Category, { label: string; color: string }> = {
  food: { label: 'Food', color: '#C2410C' },
  activity: { label: 'Activity', color: '#1D4ED8' },
  sight: { label: 'Sight', color: '#0F766E' },
  nightlife: { label: 'Nightlife', color: '#7C3AED' },
  stay: { label: 'Stay', color: '#1B2430' },
  other: { label: 'Other', color: '#6B7280' },
}
export const PICKABLE_CATS: Category[] = ['food', 'activity', 'sight', 'nightlife', 'other']

export const GUEST_COLORS = ['#B4471E', '#1D4ED8', '#0F766E', '#7C3AED', '#8A5A2B', '#BE185D', '#047857', '#9A3B1E', '#17324D']

export function applyTheme(_el: HTMLElement | null, t: Theme) {
  // set on <html> so pop-ups rendered outside the app pick up the trip's look too
  const s = document.documentElement.style
  s.setProperty('--bg', t.bg)
  s.setProperty('--surface', t.surface)
  s.setProperty('--sunk', t.sunk)
  s.setProperty('--line', t.line)
  s.setProperty('--ink', t.ink)
  s.setProperty('--muted', t.muted)
  s.setProperty('--accent', t.accent)
  s.setProperty('--soft', t.soft)
  s.setProperty('--soft-ink', t.softInk)
  s.setProperty('--display', `${t.font}, Inter, system-ui, sans-serif`)
  s.setProperty('--tiles', t.tiles)
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', t.bg)
}

// One color per day so the itinerary and map can be read at a glance (all pass contrast with white text).
export const DAY_COLORS = ['#1D4ED8', '#B45309', '#047857', '#BE185D', '#6D28D9', '#0E7490', '#B91C1C', '#4D7C0F', '#7E22CE', '#C2410C', '#0F766E', '#A21CAF']
export const dayColor = (i: number) => DAY_COLORS[((i % DAY_COLORS.length) + DAY_COLORS.length) % DAY_COLORS.length]
