import { useEffect, useRef, useState } from 'react'
import { CATS } from '../lib/themes'
import { findPlace } from '../lib/geo'
import { parsePlanLocally, type ParsedItem, type ParsedPlan, type ParsedStay } from '../lib/parsePlan'
import { supabase } from '../lib/supabase'
import { useTripCtx } from '../lib/tripctx'
import { errText, useToast } from '../lib/ui'
import { Icon, Sheet } from '../components/bits'

type Step = 'paste' | 'reading' | 'review' | 'saving'

export default function ImportPlan({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, days, size, refresh } = useTripCtx()
  const toast = useToast()
  const [step, setStep] = useState<Step>('paste')
  const [text, setText] = useState('')
  const [plan, setPlan] = useState<ParsedPlan>({ items: [], stays: [] })
  const [keep, setKeep] = useState<Set<number>>(new Set())
  const [keepStays, setKeepStays] = useState<Set<number>>(new Set())
  const [progress, setProgress] = useState('')
  const [usedAi, setUsedAi] = useState(false)
  const file = useRef<HTMLInputElement>(null)

  useEffect(() => { if (open) { setStep('paste'); setText(''); setPlan({ items: [], stays: [] }); setProgress('') } }, [open])

  const dates = days.map((d) => d.date)
  const city = data.trip.destination?.split(',')[0] ?? null

  async function read() {
    if (!text.trim()) { toast('Paste your plan or pick a file first'); return }
    setStep('reading')
    let p: ParsedPlan | null = null
    try {
      const r = await fetch('/api/plan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, destination: data.trip.destination, start: data.trip.start_date, end: data.trip.end_date }) })
      if (r.ok) {
        const j = (await r.json()) as { items: ParsedItem[]; stays: ParsedStay[] }
        p = { items: j.items.map((i) => ({ ...i, date: i.date && dates.includes(i.date) ? i.date : null, category: (['food', 'activity', 'sight', 'nightlife'].includes(i.category) ? i.category : 'other') })), stays: j.stays }
        setUsedAi(true)
      }
    } catch { /* fall back */ }
    if (!p) { p = parsePlanLocally(text, dates, city); setUsedAi(false) }
    const existing = new Set(data.places.map((x) => x.name.toLowerCase()))
    p.items = p.items.filter((i, k, a) => !existing.has(i.name.toLowerCase()) && a.findIndex((y) => y.name.toLowerCase() === i.name.toLowerCase()) === k)
    setPlan(p)
    setKeep(new Set(p.items.map((_, k) => k)))
    setKeepStays(new Set(p.stays.map((_, k) => k)))
    setStep('review')
  }

  async function save() {
    setStep('saving')
    const chosen = plan.items.filter((_, k) => keep.has(k))
    const stays = plan.stays.filter((_, k) => keepStays.has(k))
    const center = data.trip.lat != null && data.trip.lng != null ? { lat: data.trip.lat, lng: data.trip.lng } : null
    const rows = []
    let found = 0
    for (let k = 0; k < chosen.length; k++) {
      const it = chosen[k]
      setProgress(`Finding ${k + 1} of ${chosen.length} on the map: ${it.name}`)
      const hit = await findPlace(`${it.name}${it.city ? ' ' + it.city : ''}`, center, 1500, data.trip.region_codes)
      if (hit) found++
      rows.push({ trip_id: data.trip.id, name: it.name, address: hit?.address || it.city || null, lat: hit?.lat ?? null, lng: hit?.lng ?? null, category: it.category, day: it.date, time: it.date ? it.time : null, notes: it.notes, url: hit?.url ?? null, google_place_id: hit?.placeId ?? null })
    }
    for (const s of stays) {
      setProgress(`Finding your stay: ${s.name}`)
      const hit = await findPlace(`${s.name}${s.city ? ' ' + s.city : ''}`, center, 1500, data.trip.region_codes)
      const { error } = await supabase.from('stays').insert({ trip_id: data.trip.id, name: s.name, address: hit?.address || s.city, lat: hit?.lat ?? null, lng: hit?.lng ?? null, check_in: s.check_in && dates.includes(s.check_in) ? s.check_in : null, check_out: s.check_out, cost: s.cost })
      if (error) toast(errText(error))
    }
    if (rows.length) {
      const { error } = await supabase.from('places').insert(rows)
      if (error) { toast(errText(error)); setStep('review'); return }
    }
    refresh()
    toast(`Added ${rows.length} ${rows.length === 1 ? 'place' : 'places'}${stays.length ? ` and ${stays.length} ${stays.length === 1 ? 'stay' : 'stays'}` : ''}. ${rows.length - found ? `${rows.length - found} didn't get a map pin.` : ''}`)
    onClose()
  }

  async function pickFile(f: File | undefined) {
    if (!f) return
    if (/\.(pdf|docx?|xlsx?|pages|numbers)$/i.test(f.name)) { toast('Copy the text out of that file and paste it here, or save it as .csv or .txt'); return }
    setText(await f.text())
  }

  const toggle = (set: Set<number>, k: number, fn: (s: Set<number>) => void) => { const n = new Set(set); if (n.has(k)) n.delete(k); else n.add(k); fn(n) }
  const groups: { label: string; idx: number[] }[] = []
  for (const d of days) { const idx = plan.items.map((it, k) => (it.date === d.date ? k : -1)).filter((k) => k >= 0); if (idx.length) groups.push({ label: `Day ${d.index + 1} · ${d.long}`, idx }) }
  const wish = plan.items.map((it, k) => (!it.date ? k : -1)).filter((k) => k >= 0)
  if (wish.length) groups.push({ label: 'Wishlist (no day)', idx: wish })

  return (
    <Sheet open={open} onClose={onClose} size={size} tall title="Import a plan">
      {step === 'paste' && (
        <div className="stack">
          <div className="muted">Paste a rough itinerary from notes, a doc or a chat, or upload a spreadsheet saved as CSV. Lines under “Day 2” or “May 18” headings go on that day; everything else goes on the wishlist.</div>
          <textarea className="textarea" value={text} onChange={(e) => setText(e.target.value)} placeholder={'Day 1 – Lisbon\nMorning: Belém Tower\nLunch at Time Out Market\n7pm dinner at Cervejaria Ramiro\n\nDay 2 – Lisbon\nSintra day trip\n\nIdeas\nFado show\nLX Factory'} rows={12} />
          <input ref={file} type="file" accept=".txt,.csv,.tsv,.md,text/plain,text/csv" hidden onChange={(e) => pickFile(e.target.files?.[0])} />
          <div className="row gap wrap">
            <button className="btn" onClick={() => file.current?.click()}><Icon name="plus" size={16} /> Upload a file</button>
            <span className="muted small">.csv or .txt</span>
          </div>
          <button className="btn primary big" onClick={read}>Read my plan</button>
        </div>
      )}
      {step === 'reading' && <div className="stack center-text"><div className="b pulse">Reading your plan…</div><div className="shim" /><div className="shim" /></div>}
      {step === 'review' && (
        <div className="stack">
          <div className="muted small">{plan.items.length ? `Found ${plan.items.length} places${plan.stays.length ? ` and ${plan.stays.length} stays` : ''}. Untick anything you don't want.` : 'Nothing to add. Try putting one place on each line.'}{!usedAi && plan.items.length ? ' (Read with the basic reader. Turn on the Claude key for smarter reading.)' : ''}</div>
          {plan.stays.length > 0 && (
            <div className="stack-sm">
              <div className="label">Stays</div>
              {plan.stays.map((s, k) => (
                <label className="pick-row" key={'s' + k}><input type="checkbox" checked={keepStays.has(k)} onChange={() => toggle(keepStays, k, setKeepStays)} /><span className="grow"><span className="b">{s.name}</span><span className="muted small block">{[s.city, s.check_in && `${s.check_in} → ${s.check_out}`].filter(Boolean).join(' · ')}</span></span></label>
              ))}
            </div>
          )}
          {groups.map((g) => (
            <div className="stack-sm" key={g.label}>
              <div className="label">{g.label}</div>
              {g.idx.map((k) => { const it = plan.items[k]; return (
                <label className="pick-row" key={k}>
                  <input type="checkbox" checked={keep.has(k)} onChange={() => toggle(keep, k, setKeep)} />
                  <span className="dot" style={{ background: CATS[it.category].color }} />
                  <span className="grow"><span className="b">{it.name}</span><span className="muted small block">{[it.time, it.city, it.notes].filter(Boolean).join(' · ')}</span></span>
                </label>
              ) })}
            </div>
          ))}
          <div className="row gap">
            <button className="btn" onClick={() => setStep('paste')}>Back</button>
            <button className="btn primary grow" disabled={!keep.size && !keepStays.size} onClick={save}>Add {keep.size + keepStays.size} to the trip</button>
          </div>
        </div>
      )}
      {step === 'saving' && <div className="stack center-text"><div className="b pulse">{progress || 'Adding…'}</div><div className="muted small">Each place gets looked up on the map. Big plans take a minute.</div></div>}
    </Sheet>
  )
}
