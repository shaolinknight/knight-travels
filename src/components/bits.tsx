import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Theme } from '../lib/themes'

const PATHS: Record<string, string> = {
  plan: 'M4 7a2 2 0 012-2h12a2 2 0 012 2v12a2 2 0 01-2 2H6a2 2 0 01-2-2zM4 10h16M8 3v4M16 3v4',
  map: 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14',
  discover: 'M12 3a9 9 0 110 18 9 9 0 010-18zM15.5 8.5l-2 5-5 2 2-5z',
  places: 'M12 21s-7-6.2-7-11.5a7 7 0 0114 0C19 14.8 12 21 12 21zM12 7a2.5 2.5 0 110 5 2.5 2.5 0 010-5z',
  guests: 'M9 11a4 4 0 110-8 4 4 0 010 8zM2 21a7 7 0 0114 0M16 3.5a4 4 0 010 7.5M22 21a6 6 0 00-4-5.6',
  budget: 'M3 7a2 2 0 012-2h13v4M3 7v11a2 2 0 002 2h15V9H5a2 2 0 01-2-2zM16 14h1',
  polls: 'M5 20V11M12 20V4M19 20v-6',
  lists: 'M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2',
  more: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  settings: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  back: 'M15 6l-6 6 6 6',
  next: 'M9 6l6 6-6 6',
  down: 'M6 9l6 6 6-6',
  updown: 'M7 10l5-5 5 5M7 14l5 5 5-5',
  search: 'M11 4a7 7 0 110 14 7 7 0 010-14zM20 20l-3.5-3.5',
  home: 'M3 11l9-7 9 7v9H3z',
  bed: 'M3 18v-7a2 2 0 012-2h14a2 2 0 012 2v7M3 14h18M7 9V6h10v3M3 18v2M21 18v2',
  up: 'M7 11v9H4v-9zM7 11l4-8a2 2 0 012 2v4h6a2 2 0 012 2.3l-1.4 7A2 2 0 0117.6 20H7',
  dn: 'M17 13V4h3v9zM17 13l-4 8a2 2 0 01-2-2v-4H5a2 2 0 01-2-2.3l1.4-7A2 2 0 016.4 4H17',
  check: 'M5 12l5 5 9-10',
  pin: 'M12 21s-7-6.2-7-11.5a7 7 0 0114 0C19 14.8 12 21 12 21z',
  link: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1',
  refresh: 'M4 4v6h6M20 20v-6h-6M5.5 15a7 7 0 0012 2.5M18.5 9a7 7 0 00-12-2.5',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0',
  clock: 'M12 3a9 9 0 110 18 9 9 0 010-18zM12 7v5l3 2',
  globe: 'M12 3a9 9 0 110 18 9 9 0 010-18zM3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2',
  plane: 'M17.8 19.2L16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  tag: 'M3 12V4h8l10 10-8 8zM7.5 7.5h.01',
}

export function Icon({ name, size = 20, stroke = 2, className, style }: { name: keyof typeof PATHS | string; size?: number; stroke?: number; className?: string; style?: React.CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className} style={style}>
      <path d={PATHS[name] || ''} />
    </svg>
  )
}

export function Illo({ theme, height = 54, className, style }: { theme: Theme; height?: number; className?: string; style?: React.CSSProperties }) {
  return (
    <svg width="100%" height={height} viewBox="0 0 240 64" preserveAspectRatio="xMidYMax slice" aria-hidden="true" className={className} style={style}>
      {theme.illo.map((p, i) => <path key={i} d={p.d} fill={p.fill} />)}
    </svg>
  )
}

export function Avatar({ name, color, size = 32, ring }: { name: string; color?: string | null; size?: number; ring?: string }) {
  return (
    <span className="avatar" style={{ width: size, height: size, borderRadius: size / 2, background: color || '#17324D', fontSize: Math.round(size * 0.4), boxShadow: ring ? `0 0 0 2px ${ring}` : undefined }}>
      {(name || '?').trim().charAt(0).toUpperCase()}
    </span>
  )
}

export function Loader({ theme, title }: { theme: Theme; title: string }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => setI((x) => x + 1), 700)
    return () => window.clearInterval(t)
  }, [])
  return (
    <div className="loader" role="status" aria-live="polite" style={{ background: theme.bg, color: theme.ink }}>
      <div className="loader-scene">
        <svg width="240" height="64" viewBox="0 0 240 64" aria-hidden="true" className="loader-illo">
          {theme.illo.map((p, k) => <path key={k} d={p.d} fill={p.fill} />)}
        </svg>
        <svg width="240" height="60" viewBox="0 0 240 60" aria-hidden="true" className="loader-arc">
          <path d="M10 50Q120 -10 230 50" fill="none" stroke={theme.line} strokeWidth="2" strokeDasharray="4 6" />
        </svg>
        <div className="fly" style={{ color: theme.accent }}>
          <svg width="32" height="32" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M21 15.5v-2l-8-5V3.5a1.5 1.5 0 00-3 0V8.5l-8 5v2l8-2.5V18l-2 1.5V21l3.5-1 3.5 1v-1.5L13 18v-5z" transform="rotate(90 12 12)" />
          </svg>
        </div>
      </div>
      <div className="loader-title" style={{ fontFamily: `${theme.font}, Inter, sans-serif` }}>{title}</div>
      <div className="loader-msg" style={{ color: theme.muted }}>{theme.messages[i % theme.messages.length]}</div>
      <div className="loader-bar" style={{ background: theme.sunk }}><div className="bar-fill" style={{ background: theme.accent }} /></div>
    </div>
  )
}

export function Sheet({ open, onClose, children, title, tall, size }: { open: boolean; onClose: () => void; children: ReactNode; title?: string; tall?: boolean; size: 'phone' | 'tablet' | 'desktop' }) {
  useEffect(() => {
    if (!open) return
    const on = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [open, onClose])
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [open])
  if (!open) return null
  return createPortal(
    <div className={'sheet-wrap ' + (size === 'phone' ? 'is-phone' : 'is-wide')}>
      <button className="sheet-scrim" aria-label="Close" onClick={onClose} />
      <div className={'sheet enter' + (tall ? ' tall' : '')} role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-head">
          {size === 'phone' && <span className="grabber" />}
          <div className="row between">
            {title ? <h2 className="h2">{title}</h2> : <span />}
            <button className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="close" size={18} /></button>
          </div>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

export function Chips<T extends string | number>({ options, value, onChange, small }: { options: { value: T; label: string; color?: string }[]; value: T | null; onChange: (v: T) => void; small?: boolean }) {
  return (
    <div className={'chips scroll-x' + (small ? ' small' : '')}>
      {options.map((o) => (
        <button key={String(o.value)} className={'chip' + (o.value === value ? ' on' : '')} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.color && <span className="dot" style={{ background: o.color }} />}
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>
}
