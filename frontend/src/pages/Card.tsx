import { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { api, shownNumber, supabase, toast } from '../lib'
import type { Profile } from '../lib'

const EMOJI = ['🙂', '🦋', '🎧', '🌿', '🚀', '🎨', '☕', '🏀', '📚', '🌍']

export default function Card({ profile, onSaved }: { profile: Profile | null; onSaved: (p: Profile) => void }) {
  const [f, setF] = useState({
    display_name: profile?.display_name ?? '', emoji: profile?.emoji ?? '🙂', bio: profile?.bio ?? '',
    sim1: profile?.sim1 ?? '', sim2: profile?.sim2 ?? '', custom: profile?.custom ?? '',
    pick: profile?.pick ?? 'sim1', channel: profile?.channel ?? 'wa',
  })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k: string, v: string) => setF(s => ({ ...s, [k]: v }))

  async function save() {
    setErr(''); setBusy(true)
    try {
      const p = await api<Profile>('/api/me', { method: 'PUT', body: JSON.stringify({ ...f, sim2: f.sim2 || null, custom: f.custom || null }) })
      onSaved(p); toast('Card saved')
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  async function rotate() { const r = await api<{ share_code: string }>('/api/me/rotate-code', { method: 'POST' }); onSaved({ ...profile!, share_code: r.share_code }); toast('New QR code ready') }
  async function wipe() {
    if (!confirm('Delete your card, history and location data? This can’t be undone.')) return
    await api('/api/me', { method: 'DELETE' }); await supabase.auth.signOut()
  }

  const link = profile ? `${window.location.origin}/c/${profile.share_code}` : ''
  return (
    <div className="page">
      <h1>{profile ? 'My card' : 'Set up your card'}</h1>
      <p className="lede">{profile ? <>People you accept will see <b className="num">{shownNumber(profile)}</b>.</> : 'Tell people who you are and which number to share.'}</p>

      <label>Name</label>
      <input value={f.display_name} maxLength={40} onChange={e => set('display_name', e.target.value)} placeholder="Ada" />
      <label>Pick an icon</label>
      <div className="chips">{EMOJI.map(e => <button key={e} type="button" className={`chip ${f.emoji === e ? 'on' : ''}`} onClick={() => set('emoji', e)} aria-label={`Icon ${e}`}>{e}</button>)}</div>
      <label>One line about you (optional)</label>
      <input value={f.bio} maxLength={80} onChange={e => set('bio', e.target.value)} placeholder="Designer, here for the conference" />

      <h2>Numbers</h2>
      <label>SIM 1 (shared by default)</label>
      <input inputMode="tel" value={f.sim1} onChange={e => set('sim1', e.target.value)} placeholder="0803 000 0000 or +234…" />
      <label>SIM 2 (optional)</label>
      <input inputMode="tel" value={f.sim2} onChange={e => set('sim2', e.target.value)} placeholder="Second SIM" />
      <label>Any other number (optional)</label>
      <input inputMode="tel" value={f.custom} onChange={e => set('custom', e.target.value)} placeholder="Work or business line" />

      <label>Number to share</label>
      <div className="chips">
        {([['sim1', 'SIM 1'], ['sim2', 'SIM 2'], ['custom', 'Other number']] as const).map(([k, t]) =>
          <button key={k} type="button" className={`chip ${f.pick === k ? 'on' : ''}`} onClick={() => set('pick', k)}>{t}</button>)}
      </div>
      <label>Best way to reach me</label>
      <div className="chips">
        <button type="button" className={`chip ${f.channel === 'wa' ? 'on' : ''}`} onClick={() => set('channel', 'wa')}>WhatsApp</button>
        <button type="button" className={`chip ${f.channel === 'call' ? 'on' : ''}`} onClick={() => set('channel', 'call')}>Phone call</button>
      </div>
      {err && <p className="err">{err}</p>}
      <button className="btn primary wide" disabled={busy} onClick={save}>{profile ? 'Save changes' : 'Create my card'}</button>

      {profile && <>
        <h2>Scan to connect</h2>
        <div className="qr"><QRCodeSVG value={link} size={176} bgColor="#ffffff" fgColor="#0d2b2a" marginSize={2} /></div>
        <p className="mute center">Anyone who scans this sends you a request. You decide whether to accept.</p>
        <div className="row-btns">
          <button className="btn" onClick={() => navigator.clipboard.writeText(link).then(() => toast('Link copied'))}>Copy link</button>
          <button className="btn" onClick={rotate}>Make a new code</button>
        </div>
        <div className="row-btns">
          <button className="btn" onClick={() => supabase.auth.signOut()}>Sign out</button>
          <button className="btn danger" onClick={wipe}>Delete my data</button>
        </div>
      </>}
    </div>
  )
}
