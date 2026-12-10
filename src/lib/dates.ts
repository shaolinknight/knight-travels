const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function parseDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export interface Day { date: string; index: number; dow: string; num: string; label: string; long: string }

export function tripDays(start: string | null, end: string | null): Day[] {
  if (!start) return []
  const a = parseDate(start)
  const b = end ? parseDate(end) : a
  const out: Day[] = []
  for (let d = new Date(a), i = 0; d <= b && i < 60; d.setDate(d.getDate() + 1), i++) {
    out.push({
      date: iso(d), index: i, dow: DOW[d.getDay()], num: String(d.getDate()),
      label: `${DOW[d.getDay()]} ${MON[d.getMonth()]} ${d.getDate()}`,
      long: `${DOW[d.getDay()]}, ${MON[d.getMonth()]} ${d.getDate()}`,
    })
  }
  return out
}

export function shortDate(s: string | null): string {
  if (!s) return ''
  const d = parseDate(s)
  return `${MON[d.getMonth()]} ${d.getDate()}`
}

export function dateRange(start: string | null, end: string | null): string {
  if (!start) return 'Dates not set'
  const a = parseDate(start)
  if (!end || end === start) return `${MON[a.getMonth()]} ${a.getDate()}, ${a.getFullYear()}`
  const b = parseDate(end)
  if (a.getFullYear() !== b.getFullYear()) return `${shortDate(start)}, ${a.getFullYear()} – ${shortDate(end)}, ${b.getFullYear()}`
  if (a.getMonth() === b.getMonth()) return `${MON[a.getMonth()]} ${a.getDate()}–${b.getDate()}, ${a.getFullYear()}`
  return `${shortDate(start)} – ${shortDate(end)}, ${a.getFullYear()}`
}

export function countdown(start: string | null, end: string | null): string {
  if (!start) return 'Pick dates'
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const a = parseDate(start)
  const b = end ? parseDate(end) : a
  const days = Math.round((a.getTime() - today.getTime()) / 86400000)
  if (days > 1) return `In ${days} days`
  if (days === 1) return 'Tomorrow'
  if (today <= b) return 'Happening now'
  return 'Done'
}

export const TIME_PRESETS = [
  { label: 'Morning', time: '9:00 AM' },
  { label: 'Lunch', time: '12:30 PM' },
  { label: 'Afternoon', time: '3:00 PM' },
  { label: 'Dinner', time: '7:00 PM' },
  { label: 'Night', time: '9:30 PM' },
]

export function minutes(t: string | null): number {
  const m = /(\d+):(\d+)\s*(AM|PM)/i.exec(t || '')
  if (!m) return 9999
  let h = Number(m[1]) % 12
  if (m[3].toUpperCase() === 'PM') h += 12
  return h * 60 + Number(m[2])
}

export function fromInputTime(v: string): string {
  const [hh, mm] = v.split(':').map(Number)
  if (Number.isNaN(hh)) return ''
  const ap = hh >= 12 ? 'PM' : 'AM'
  const h = hh % 12 === 0 ? 12 : hh % 12
  return `${h}:${String(mm).padStart(2, '0')} ${ap}`
}
export function toInputTime(t: string | null): string {
  const m = minutes(t)
  if (m === 9999) return ''
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
