import { useEffect, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'
import { THEMES, applyTheme } from './lib/themes'
import { dateRange } from './lib/dates'
import { errText, usePath } from './lib/ui'
import { Illo, Loader } from './components/bits'
import Home from './Home'
import TripApp from './TripApp'

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [path, navigate] = usePath()

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  // remember invite links opened before signing in
  const join = /^\/join\/([a-z0-9]+)/i.exec(path)?.[1]
  useEffect(() => { if (join) localStorage.setItem('kt-join', join) }, [join])

  if (session === undefined) return <Loader theme={THEMES.city} title="Knight Travels" />
  if (!session) return <SignIn />

  const pendingJoin = join || localStorage.getItem('kt-join')
  if (pendingJoin) return <Join code={pendingJoin} navigate={navigate} />

  const trip = /^\/trip\/([0-9a-f-]{36})(?:\/([a-z]+))?/.exec(path)
  if (trip) return <TripApp key={trip[1]} tripId={trip[1]} viewParam={trip[2]} userId={session.user.id} navigate={navigate} />
  return <Home userId={session.user.id} email={session.user.email || ''} navigate={navigate} />
}

function SignIn() {
  const root = useRef<HTMLDivElement>(null)
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [showCode, setShowCode] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => { if (root.current) applyTheme(root.current, THEMES.beach) }, [])

  async function send() {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setMsg('Enter your email address'); return }
    setBusy(true); setMsg(null)
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: window.location.href, shouldCreateUser: true } })
    setBusy(false)
    if (error) { setMsg(errText(error)); return }
    setStep('code')
  }
  async function verify() {
    setBusy(true); setMsg(null)
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' })
    setBusy(false)
    if (error) setMsg(errText(error))
  }

  return (
    <div ref={root} className="signin">
      <div className="signin-card">
        <div className="brand"><span className="brand-mark">K</span><span className="brand-name">Knight Travels</span></div>
        <Illo theme={THEMES.beach} height={64} />
        <h1 className="display">Plan trips together</h1>
        <p className="muted">One place for the itinerary, the map, who's coming and where everyone sleeps.</p>
        {step === 'email' ? (
          <form className="stack" onSubmit={(e) => { e.preventDefault(); send() }}>
            <label className="field"><span className="label">Email</span>
              <input type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@email.com" autoFocus />
            </label>
            <button className="btn primary big" disabled={busy} type="submit">{busy ? 'Sending…' : 'Email me a sign-in link'}</button>
          </form>
        ) : (
          <form className="stack" onSubmit={(e) => { e.preventDefault(); verify() }}>
            <div className="tip">We sent a sign-in link to <b>{email}</b>. Open the email on this device and tap the link. You can close this tab.</div>
            {!showCode ? (
              <button className="btn ghost" type="button" onClick={() => setShowCode(true)}>My email has a code instead</button>
            ) : (
              <>
                <label className="field"><span className="label">Code</span>
                  <input className="code-input" inputMode="numeric" autoComplete="one-time-code" maxLength={10} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="123456" autoFocus />
                </label>
                <button className="btn primary big" disabled={busy || code.length < 6} type="submit">{busy ? 'Checking…' : 'Sign in'}</button>
              </>
            )}
            <button className="btn ghost" type="button" onClick={() => { setStep('email'); setCode(''); setShowCode(false) }}>Use a different email</button>
          </form>
        )}
        {msg && <div className="error-text">{msg}</div>}
      </div>
    </div>
  )
}

function Join({ code, navigate }: { code: string; navigate: (p: string, replace?: boolean) => void }) {
  const root = useRef<HTMLDivElement>(null)
  const [preview, setPreview] = useState<{ name: string; destination: string | null; start_date: string | null; end_date: string | null; vibe: keyof typeof THEMES; role: string } | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const theme = THEMES[preview?.vibe ?? 'city']
  useEffect(() => { if (root.current) applyTheme(root.current, theme) }, [theme])
  useEffect(() => {
    supabase.rpc('trip_preview', { p_code: code }).then(({ data, error }) => {
      if (error || !data?.length) setErr('That invite link is not valid anymore. Ask for a new one.')
      else setPreview(data[0])
    })
  }, [code])

  function done(path: string) { localStorage.removeItem('kt-join'); navigate(path, true) }
  async function accept() {
    setBusy(true)
    const { data, error } = await supabase.rpc('join_trip', { p_code: code })
    setBusy(false)
    if (error) { setErr(errText(error)); return }
    done('/trip/' + data + '/plan')
  }

  return (
    <div ref={root} className="signin">
      <div className="signin-card">
        <Illo theme={theme} height={64} />
        {err ? (
          <>
            <h1 className="display">Hmm</h1>
            <p className="muted">{err}</p>
            <button className="btn primary big" onClick={() => done('/')}>Go to my trips</button>
          </>
        ) : !preview ? (
          <div className="muted pulse">Opening your invite…</div>
        ) : (
          <>
            <div className="eyebrow">You're invited</div>
            <h1 className="display" style={{ fontFamily: `${theme.font}, Inter, sans-serif` }}>{preview.name}</h1>
            <p className="muted">{dateRange(preview.start_date, preview.end_date)}{preview.destination ? ' · ' + preview.destination : ''}</p>
            <p className="small">{preview.role === 'editor' ? 'You’ll be able to add places and change the plan.' : 'You’ll be able to see the plan, vote and check things off.'}</p>
            <button className="btn primary big" disabled={busy} onClick={accept}>{busy ? 'Joining…' : 'Join the trip'}</button>
            <button className="btn ghost" onClick={() => done('/')}>Not now</button>
          </>
        )}
      </div>
    </div>
  )
}
