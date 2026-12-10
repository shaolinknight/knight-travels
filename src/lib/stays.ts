import type { Stay } from './types'

// The stay you sleep at on a given night.
export function stayForNight(stays: Stay[], date: string): Stay | undefined {
  return stays.find((s) => s.check_in && s.check_out && s.check_in <= date && date < s.check_out)
}

// The stay you head out from on a day (the night's stay, or the one you check out of that morning).
export function baseStay(stays: Stay[], date: string | null | undefined): Stay | undefined {
  if (!date) return stays.find((s) => s.lat != null) ?? stays[0]
  return stayForNight(stays, date)
    ?? stays.find((s) => s.check_out === date)
    ?? stays.find((s) => s.check_in === date)
    ?? (stays.length === 1 ? stays[0] : undefined)
}

export function sortedStays(stays: Stay[]): Stay[] {
  return [...stays].sort((a, b) => (a.check_in || '9999').localeCompare(b.check_in || '9999'))
}
