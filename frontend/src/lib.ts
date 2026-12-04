import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()

const isPlaceholder = (value: string) => /(?:xxxx|your-|placeholder)/i.test(value)
const isValidSupabaseUrl = (value: string) => {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

export const supabaseConfigError =
  !supabaseUrl || isPlaceholder(supabaseUrl) || !isValidSupabaseUrl(supabaseUrl) ||
  !supabaseAnonKey || isPlaceholder(supabaseAnonKey)

  ? 'Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in frontend/.env to your Supabase project values, then restart the dev server.'
  : null

export const supabase = createClient(
  supabaseConfigError ? 'http://127.0.0.1:54321' : supabaseUrl!,
  supabaseConfigError ? 'missing-supabase-anon-key' : supabaseAnonKey!
)
const API = ((import.meta.env.VITE_API_URL as string) || 'https://swapp-exchange.onrender.com').replace(/\/$/, '')

export type Profile = {
  user_id: string; display_name: string; emoji: string; bio: string
  sim1: string; sim2: string | null; custom: string | null
  pick: 'sim1' | 'sim2' | 'custom'; channel: 'wa' | 'call'; share_code: string
}
export type Person = { user_id: string; display_name: string; emoji: string; bio: string; vibe: string; distance: number; status: string | null }
export type Conn = {
  id: string; direction: 'incoming' | 'outgoing'; status: 'pending' | 'accepted'
  other: { id: string; name: string; emoji: string; bio: string }
  number: string | null; channel: 'wa' | 'call' | null; expires_at: string
}

export async function api<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const { data } = await supabase.auth.getSession()
  const r = await fetch(API + path, {
    ...opts,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token ?? ''}`, ...(opts.headers || {}) },
  })
  if (!r.ok) {
    let msg = 'Something went wrong. Try again'
    try { const j = await r.json(); if (typeof j.detail === 'string') msg = j.detail; else if (r.status === 422) msg = 'Check the details you entered' } catch { /* ignore */ }
    throw new Error(msg)
  }
  return r.status === 204 ? (undefined as T) : r.json()
}

export const toast = (m: string) => window.dispatchEvent(new CustomEvent('toast', { detail: m }))
export const waLink = (num: string, text?: string) =>
  `https://wa.me/${num.replace(/\D/g, '')}${text ? `?text=${encodeURIComponent(text)}` : ''}`

export async function saveContact(name: string, num: string) {
  const vcf = `BEGIN:VCARD\nVERSION:3.0\nFN:${name}\nTEL;TYPE=CELL:${num}\nNOTE:Added with Swapp\nEND:VCARD`
  const file = new File([vcf], `${name}.vcf`, { type: 'text/vcard' })
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return }
  } catch (e) { if ((e as Error).name === 'AbortError') return }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a'); a.href = url; a.download = file.name; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  toast('Contact file downloaded. Open it to add the number')
}

export const timeLeft = (iso: string) => {
  const m = Math.max(0, Math.round((new Date(iso).getTime() - Date.now()) / 60000))
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m left` : `${m}m left`
}
export const shownNumber = (p: Profile) => (p.pick === 'sim2' && p.sim2) || (p.pick === 'custom' && p.custom) || p.sim1
