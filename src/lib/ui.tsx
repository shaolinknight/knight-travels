import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

// ---- routing (tiny, history-based) ----
export function usePath(): [string, (p: string, replace?: boolean) => void] {
  const [path, setPath] = useState(window.location.pathname)
  useEffect(() => {
    const on = () => setPath(window.location.pathname)
    window.addEventListener('popstate', on)
    return () => window.removeEventListener('popstate', on)
  }, [])
  const go = useCallback((p: string, replace = false) => {
    if (p === window.location.pathname) return
    if (replace) window.history.replaceState(null, '', p)
    else window.history.pushState(null, '', p)
    setPath(p)
    window.dispatchEvent(new Event('kt-nav'))
  }, [])
  useEffect(() => {
    const on = () => setPath(window.location.pathname)
    window.addEventListener('kt-nav', on)
    return () => window.removeEventListener('kt-nav', on)
  }, [])
  return [path, go]
}

// ---- screen size ----
export type Size = 'phone' | 'tablet' | 'desktop'
export function useSize(): Size {
  const get = (): Size => (window.innerWidth < 700 ? 'phone' : window.innerWidth < 1100 ? 'tablet' : 'desktop')
  const [s, setS] = useState<Size>(get)
  useEffect(() => {
    const on = () => setS(get())
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return s
}

// ---- toasts ----
const ToastCtx = createContext<(msg: string) => void>(() => {})
export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null)
  const t = useRef<number | undefined>(undefined)
  const show = useCallback((m: string) => {
    setMsg(m)
    window.clearTimeout(t.current)
    t.current = window.setTimeout(() => setMsg(null), 2600)
  }, [])
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg && <div className="toast enter" role="status">{msg}</div>}
    </ToastCtx.Provider>
  )
}
export const useToast = () => useContext(ToastCtx)

export function errText(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
  return String(e)
}

export function money(n: number): string {
  return '$' + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })
}
