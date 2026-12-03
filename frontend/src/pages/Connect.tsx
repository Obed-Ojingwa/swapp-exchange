import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, toast } from '../lib'

type Pub = { user_id: string; display_name: string; emoji: string; bio: string; is_me: boolean }

export default function Connect() {
  const { code } = useParams()
  const nav = useNavigate()
  const [p, setP] = useState<Pub | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => { api<Pub>(`/api/code/${code}`).then(setP).catch(e => setErr((e as Error).message)) }, [code])

  async function send() {
    try { await api('/api/connections', { method: 'POST', body: JSON.stringify({ code }) }); toast('Request sent'); nav('/inbox') }
    catch (e) { setErr((e as Error).message) }
  }
  return (
    <div className="page center">
      {p ? <>
        <div className="av huge">{p.emoji}</div>
        <h1>{p.display_name}</h1>
        <p className="lede">{p.bio}</p>
        {p.is_me ? <p className="mute">This is your own code. Let someone else scan it.</p>
          : <button className="btn primary wide" onClick={send}>Send connect request</button>}
      </> : !err && <p className="mute">Loading…</p>}
      {err && <p className="err">{err}</p>}
    </div>
  )
}
