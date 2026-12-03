import { useCallback, useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { api, supabase, supabaseConfigError } from './lib'
import type { Conn, Profile } from './lib'
import Login from './pages/Login'
import Card from './pages/Card'
import Nearby from './pages/Nearby'
import Inbox from './pages/Inbox'
import Connect from './pages/Connect'

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined)
  const [conns, setConns] = useState<Conn[] | null>(null)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    if (supabaseConfigError) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    const onToast = (e: Event) => { setMsg((e as CustomEvent<string>).detail); setTimeout(() => setMsg(''), 2600) }
    window.addEventListener('toast', onToast)
    return () => { data.subscription.unsubscribe(); window.removeEventListener('toast', onToast) }
  }, [])

  useEffect(() => {
    if (supabaseConfigError) return
    if (!session) { setProfile(session === null ? null : undefined); return }
    api<Profile | null>('/api/me').then(setProfile).catch(() => setProfile(null))
  }, [session])

  const reload = useCallback(() => { api<Conn[]>('/api/connections').then(setConns).catch(() => {}) }, [])
  useEffect(() => {
    if (!profile) return
    reload()
    const t = setInterval(reload, 8000)
    return () => clearInterval(t)
  }, [profile, reload])

  const toastEl = <div className={`toast ${msg ? 'show' : ''}`} role="status">{msg}</div>
  if (supabaseConfigError) {
    return (
      <main className="setup">
        <h1>Connect Swapp to Supabase</h1>
        <p>{supabaseConfigError}</p>
        <p>Copy <code>frontend/.env.example</code> to <code>frontend/.env</code>, replace the sample values from Supabase Project Settings → API, and restart <code>npm run dev</code>.</p>
      </main>
    )
  }
  if (session === undefined || (session && profile === undefined)) return <div className="splash">Swapp</div>
  if (!session) return <>{toastEl}<Login /></>
  if (!profile) return <>{toastEl}<Card profile={null} onSaved={setProfile} /></>

  const incoming = (conns ?? []).filter(c => c.direction === 'incoming' && c.status === 'pending').length
  return (
    <div className="shell">
      {toastEl}
      <main>
        <Routes>
          <Route path="/" element={<Nearby profile={profile} />} />
          <Route path="/inbox" element={<Inbox conns={conns} reload={reload} />} />
          <Route path="/card" element={<Card profile={profile} onSaved={setProfile} />} />
          <Route path="/c/:code" element={<Connect />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <nav className="tabs" aria-label="Main">
        <NavLink to="/" end>Nearby</NavLink>
        <NavLink to="/inbox">Inbox{incoming > 0 && <b className="badge">{incoming}</b>}</NavLink>
        <NavLink to="/card">My card</NavLink>
      </nav>
    </div>
  )
}
