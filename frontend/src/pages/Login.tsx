import { useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from '../lib'

export default function Login() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [err, setErr] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr('')
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.href } })
    if (error) setErr(error.message); else setSent(true)
  }
  const google = () => supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.href } })

  return (
    <div className="auth">
      <div className="hero-ping" aria-hidden><i /><i /><i /><span /></div>
      <h1>Share your number, not your digits.</h1>
      <p className="lede">Meet someone, tap connect, and swap numbers only when you both say yes. You pick which number they see.</p>
      {sent ? (
        <p className="note">Check your inbox. We sent a sign-in link to <b>{email}</b>.</p>
      ) : (
        <form onSubmit={submit}>
          <label htmlFor="em">Email</label>
          <input id="em" type="email" required autoComplete="email" placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} />
          <button className="btn primary wide">Email me a sign-in link</button>
          <button type="button" className="btn wide" onClick={google}>Continue with Google</button>
          {err && <p className="err">{err}</p>}
        </form>
      )}
    </div>
  )
}
