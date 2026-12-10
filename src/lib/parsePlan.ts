import type { Category } from './types'
import { TIME_PRESETS } from './dates'

export interface ParsedItem { date: string | null; time: string | null; name: string; city: string | null; category: Category; notes: string | null }
export interface ParsedStay { name: string; city: string | null; check_in: string | null; check_out: string | null; cost: number | null }
export interface ParsedPlan { items: ParsedItem[]; stays: ParsedStay[] }

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const pad = (n: number) => String(n).padStart(2, '0')

export function guessCategory(text: string): Category {
  const t = text.toLowerCase()
  if (/\b(bar|pub|club|nightlife|cocktail|rooftop drinks|fado|flamenco show|live music)\b/.test(t)) return 'nightlife'
  if (/\b(restaurant|dinner|lunch|breakfast|brunch|cafe|café|coffee|tapas|bakery|market|food|eat|pastel|churros|taberna|cervejaria|bistro|pizza)\b/.test(t)) return 'food'
  if (/\b(museum|cathedral|church|palace|castle|tower|monastery|basilica|sagrada|park güell|plaza|square|viewpoint|miradouro|old town|alhambra|alcázar|alcazar|monument|gallery)\b/.test(t)) return 'sight'
  if (/\b(tour|hike|beach|game|match|stadium|class|boat|kayak|bike|day trip|show|concert|spa|park)\b/.test(t)) return 'activity'
  return 'sight'
}

function timeFrom(text: string): { time: string | null; rest: string } {
  const m = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i.exec(text)
  if (m) return { time: `${Number(m[1])}:${m[2] || '00'} ${m[3].toUpperCase()}`, rest: (text.slice(0, m.index) + text.slice(m.index + m[0].length)).trim() }
  const w = /^(morning|breakfast|lunch|midday|afternoon|dinner|evening|night)\b\s*[:\-–—]?\s*/i.exec(text)
  if (w) {
    const k = w[1].toLowerCase()
    const label = k === 'breakfast' ? 'Morning' : k === 'midday' ? 'Lunch' : k === 'evening' ? 'Dinner' : k[0].toUpperCase() + k.slice(1)
    const t = TIME_PRESETS.find((p) => p.label === label)?.time ?? null
    return { time: t, rest: text.slice(w[0].length).trim() }
  }
  return { time: null, rest: text }
}

function dateFrom(text: string, year: number): string | null {
  const m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})\b/i.exec(text)
  if (m) return `${year}-${pad(MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1)}-${pad(Number(m[2]))}`
  const n = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/.exec(text)
  if (n) return `${n[3] ? (n[3].length === 2 ? '20' + n[3] : n[3]) : year}-${pad(Number(n[1]))}-${pad(Number(n[2]))}`
  const i = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(text)
  return i ? i[0] : null
}

function csvRows(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [], cell = '', q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++ } else if (c === '"') q = false; else cell += c }
    else if (c === '"') q = true
    else if (c === ',' || c === '\t') { row.push(cell.trim()); cell = '' }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell.trim()); rows.push(row); row = []; cell = '' }
    else cell += c
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row) }
  return rows.filter((r) => r.some(Boolean))
}

// A simple reader for when the AI helper isn't switched on: spreadsheets with headers,
// or notes with "Day 3 – Madrid" / "May 18" headings and one place per line.
export function parsePlanLocally(text: string, tripDates: string[], defaultCity: string | null): ParsedPlan {
  const year = tripDates[0] ? Number(tripDates[0].slice(0, 4)) : new Date().getFullYear()
  const items: ParsedItem[] = []
  const first = text.split('\n')[0].toLowerCase()
  if (/(name|place|activity|what)/.test(first) && /[,\t]/.test(first)) {
    const rows = csvRows(text)
    const h = rows[0].map((x) => x.toLowerCase())
    const col = (...names: string[]) => h.findIndex((x) => names.some((n) => x.includes(n)))
    const cName = col('name', 'place', 'activity', 'what'), cDay = col('day'), cDate = col('date'), cTime = col('time'), cCity = col('city', 'area', 'address', 'location', 'where'), cCat = col('category', 'type', 'kind'), cNotes = col('note', 'detail', 'comment')
    for (const r of rows.slice(1)) {
      const name = r[cName]?.trim()
      if (!name) continue
      let date: string | null = cDate >= 0 ? dateFrom(r[cDate] || '', year) : null
      if (!date && cDay >= 0) { const d = Number((r[cDay] || '').replace(/\D/g, '')); if (d >= 1 && d <= tripDates.length) date = tripDates[d - 1] }
      const t = cTime >= 0 ? timeFrom(r[cTime] || '').time : null
      const cat = (cCat >= 0 ? (r[cCat] || '').toLowerCase() : '') as Category
      items.push({ date, time: t, name, city: cCity >= 0 ? r[cCity] || defaultCity : defaultCity, category: ['food', 'activity', 'sight', 'nightlife'].includes(cat) ? cat : guessCategory(name + ' ' + (r[cNotes] || '')), notes: cNotes >= 0 ? r[cNotes] || null : null })
    }
    return { items, stays: [] }
  }

  let date: string | null = null
  let city = defaultCity
  let wish = false
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/^\s*(?:[-*•·▪◦]|\d+[.)])\s+/, '').replace(/\*\*/g, '').trim()
    if (!line) continue
    const isHeading = /^#+\s/.test(raw.trim()) || /^day\s*\d+/i.test(line) || (/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s/i.test(line) && line.length < 60) || (dateFrom(line, year) !== null && line.length < 50 && !/[a-z]{3,}\s+(at|for|to)\s/i.test(line))
    if (/^#*\s*(wishlist|ideas|maybe|optional|backup|if we have time|other ideas)/i.test(line)) { wish = true; date = null; continue }
    if (isHeading) {
      wish = false
      const dn = /^#*\s*day\s*(\d+)/i.exec(line.replace(/^#+\s*/, ''))
      date = dn && Number(dn[1]) <= tripDates.length ? tripDates[Number(dn[1]) - 1] : dateFrom(line, year)
      const c = /[–—:-]\s*([A-Z][\p{L} .'’-]+?)\s*$/u.exec(line.replace(/^#+\s*/, ''))
      if (c && !/^day\s*\d+$/i.test(c[1])) city = c[1].replace(/\s+to\s+.*$/i, '').trim()
      continue
    }
    if (/^(free time|rest|explore|travel day|fly|flight|check[- ]?in|check[- ]?out|train to|drive to)\b/i.test(line)) continue
    const { time, rest: r0 } = timeFrom(line)
    const rest = r0.replace(/^(?:(?:lunch|dinner|breakfast|brunch|coffee|drinks|tapas)\s+)?(?:at|in|to|visit|see|try)\s+/i, '')
    const [name, ...more] = rest.split(/\s+[–—-]\s+|\s*\(|:\s+/)
    const clean = name.replace(/[).]+$/, '').trim()
    if (clean.length < 3 || clean.length > 80) continue
    items.push({ date: wish ? null : date && tripDates.includes(date) ? date : null, time: wish ? null : time, name: clean, city, category: guessCategory(line), notes: more.join(' ').replace(/\)$/, '').trim() || null })
  }
  return { items, stays: [] }
}
