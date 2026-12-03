import { useState } from 'react'
import { api, saveContact, timeLeft, toast, waLink } from '../lib'
import type { Conn } from '../lib'

export default function Inbox({ conns, reload }: { conns: Conn[] | null; reload: () => void }) {
  const [ice, setIce] = useState<Record<string, string[]>>({})
  const run = async (fn: () => Promise<unknown>) => { try { await fn(); reload() } catch (e) { toast((e as Error).message) } }
  const respond = (id: string, accept: boolean) => run(() => api(`/api/connections/${id}/respond`, { method: 'POST', body: JSON.stringify({ accept }) }))
  const remove = (id: string) => run(() => api(`/api/connections/${id}`, { method: 'DELETE' }))
  const block = (c: Conn) => confirm(`Block ${c.other.name}? They won’t be able to find you again.`) && run(() => api(`/api/blocks/${c.other.id}`, { method: 'POST' }))
  async function lines(c: Conn) {
    const r = await api<{ suggestions: string[] }>('/api/ai/icebreakers', { method: 'POST', body: JSON.stringify({ name: c.other.name, context: c.other.bio }) }).catch(() => null)
    if (r) setIce(s => ({ ...s, [c.id]: r.suggestions }))
  }

  if (!conns) return <div className="page"><h1>Inbox</h1><p className="mute">Loading…</p></div>
  const reqs = conns.filter(c => c.direction === 'incoming' && c.status === 'pending')
  const waiting = conns.filter(c => c.direction === 'outgoing' && c.status === 'pending')
  const done = conns.filter(c => c.status === 'accepted')

  return (
    <div className="page">
      <h1>Inbox</h1>
      {!conns.length && <p className="lede">No requests yet. Turn on visibility in Nearby, or share your QR from My card.</p>}

      {reqs.length > 0 && <><h2>Wants to connect</h2><ul className="list">{reqs.map(c => (
        <li key={c.id}><div className="av">{c.other.emoji}</div><div className="grow"><b>{c.other.name}</b><div className="mute">{c.other.bio || 'Nearby'}</div></div>
          <button className="btn primary sm" onClick={() => respond(c.id, true)}>Accept</button>
          <button className="btn sm" onClick={() => respond(c.id, false)}>Decline</button></li>))}</ul></>}

      {waiting.length > 0 && <><h2>Waiting for a reply</h2><ul className="list">{waiting.map(c => (
        <li key={c.id}><div className="av">{c.other.emoji}</div><div className="grow"><b>{c.other.name}</b><div className="mute">Request sent · {timeLeft(c.expires_at)}</div></div>
          <button className="btn sm" onClick={() => remove(c.id)}>Cancel</button></li>))}</ul></>}

      {done.length > 0 && <><h2>Connected</h2><p className="mute">These clear themselves after 24 hours. Save the ones you want to keep.</p>
        <ul className="list">{done.map(c => (
          <li key={c.id} className="stack">
            <div className="line"><div className="av">{c.other.emoji}</div><div className="grow"><b>{c.other.name}</b><div className="mute">{c.other.bio} {timeLeft(c.expires_at)}</div></div></div>
            <div className="big num">{c.number}</div>
            <div className="row-btns">
              {c.channel === 'wa' ? <>
                <a className="btn primary" href={waLink(c.number!)} target="_blank" rel="noopener noreferrer">WhatsApp</a>
                <a className="btn" href={`tel:${c.number}`}>Call</a></> : <>
                <a className="btn primary" href={`tel:${c.number}`}>Call</a>
                <a className="btn" href={waLink(c.number!)} target="_blank" rel="noopener noreferrer">WhatsApp</a></>}
              <button className="btn" onClick={() => saveContact(c.other.name, c.number!)}>Save contact</button>
            </div>
            <div className="row-btns">
              <button className="btn sm" onClick={() => lines(c)}>Suggest an opener</button>
              <button className="btn sm" onClick={() => remove(c.id)}>Remove</button>
              <button className="btn sm danger" onClick={() => block(c)}>Block</button>
            </div>
            {ice[c.id]?.map(t => <a key={t} className="opener" href={waLink(c.number!, t)} target="_blank" rel="noopener noreferrer">{t}</a>)}
          </li>))}</ul></>}
    </div>
  )
}
