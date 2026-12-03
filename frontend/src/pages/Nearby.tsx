import { useCallback, useEffect, useState } from 'react'
import { api, toast } from '../lib'
import type { Person, Profile } from '../lib'

const VIBES = ['Open to chat', 'At the event', 'Networking', 'Making friends']
const RADII = [100, 300, 1000]

function getPos(): Promise<GeolocationPosition> {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error('This browser can’t share location'))
    navigator.geolocation.getCurrentPosition(res, () => rej(new Error('Allow location access to see people nearby')), { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 })
  })
}
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7)

export default function Nearby({ profile }: { profile: Profile }) {
  const [visible, setVisible] = useState(() => localStorage.getItem('swapp.visible') === '1')
  const [vibe, setVibe] = useState(VIBES[0])
  const [radius, setRadius] = useState(300)
  const [people, setPeople] = useState<Person[]>([])
  const [err, setErr] = useState('')

  const tick = useCallback(async () => {
    const { latitude: lat, longitude: lng } = (await getPos()).coords
    await api('/api/presence', { method: 'POST', body: JSON.stringify({ lat, lng, visible: true, vibe }) })
    setPeople(await api<Person[]>(`/api/nearby?lat=${lat}&lng=${lng}&radius=${radius}`)); setErr('')
  }, [vibe, radius])

  useEffect(() => {
    if (!visible) return
    let on = true
    const run = () => tick().catch(e => on && setErr((e as Error).message))
    run(); const t = setInterval(run, 12000)
    return () => { on = false; clearInterval(t) }
  }, [visible, tick])

  async function toggle() {
    const v = !visible; setVisible(v); localStorage.setItem('swapp.visible', v ? '1' : '0')
    if (!v) { setPeople([]); api('/api/presence', { method: 'POST', body: JSON.stringify({ visible: false }) }).catch(() => {}) }
  }
  async function connect(p: Person) {
    try { await api('/api/connections', { method: 'POST', body: JSON.stringify({ target_id: p.user_id }) }); setPeople(l => l.map(x => x.user_id === p.user_id ? { ...x, status: 'pending' } : x)); toast(`Request sent to ${p.display_name}`) }
    catch (e) { toast((e as Error).message) }
  }

  return (
    <div className="page">
      <h1>Hi {profile.display_name}</h1>
      <p className="lede">Turn on visibility to see who is open to connect around you. Others only see you while it’s on.</p>

      <div className="radar" aria-hidden>
        <i /><i /><i /><div className="me">{profile.emoji}</div>
        {visible && people.map(p => {
          const a = (hash(p.user_id) % 360) * Math.PI / 180, r = 22 + Math.min(1, p.distance / radius) * 24
          return <div key={p.user_id} className="blip" style={{ left: `${50 + Math.cos(a) * r}%`, top: `${50 + Math.sin(a) * r}%` }}>{p.emoji}</div>
        })}
      </div>

      <div className="switch-row">
        <div><b>{visible ? 'You’re visible' : 'You’re hidden'}</b><div className="mute">{visible ? 'Location refreshes every 12 seconds' : 'Nobody nearby can see you'}</div></div>
        <button className={`sw ${visible ? 'on' : ''}`} onClick={toggle} role="switch" aria-checked={visible} aria-label="Visible to people nearby" />
      </div>

      {visible && <>
        <div className="chips">{VIBES.map(v => <button key={v} className={`chip ${vibe === v ? 'on' : ''}`} onClick={() => setVibe(v)}>{v}</button>)}</div>
        <div className="chips">{RADII.map(r => <button key={r} className={`chip ${radius === r ? 'on' : ''}`} onClick={() => setRadius(r)}>{r >= 1000 ? '1 km' : `${r} m`}</button>)}</div>
        {err && <p className="err">{err}</p>}
        <ul className="list">
          {people.map(p => (
            <li key={p.user_id}>
              <div className="av">{p.emoji}</div>
              <div className="grow"><b>{p.display_name}</b><div className="mute">{p.distance} m away · {p.vibe || 'Open to chat'}{p.bio ? ` · ${p.bio}` : ''}</div></div>
              {p.status === 'accepted' ? <span className="pill ok">Connected</span> : p.status === 'pending' ? <span className="pill">Pending</span> : <button className="btn primary sm" onClick={() => connect(p)}>Connect</button>}
            </li>
          ))}
        </ul>
        {!people.length && !err && <p className="mute center">Nobody visible within {radius >= 1000 ? '1 km' : `${radius} m`} yet. Try a wider range, or share your QR from My card.</p>}
      </>}
    </div>
  )
}
