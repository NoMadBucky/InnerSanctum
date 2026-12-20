import { useCallback, useEffect, useRef, useState } from 'react'
import { subscribe } from './updates'
import { sessionChanged } from './signOut'

export type Person = { id: string; name: string; avatar: string | null; did?: string | null; username?: string }
export type Contact = Person & { card?: string; sentCard?: string }
export type Mailbox = { peer: string; channel: string; notes: { id: string; sender: string; expires: number }[] }
export type CardAudience = 'private' | 'crew' | 'met' | 'members'
export type FeedAudience = CardAudience | 'echoes'
export type Entry = { id: string; author: Person; createdAt: string }
export type Note = Entry & {
  text: string; place?: string; drawing: boolean; image?: string
  replies: (Entry & { text: string })[]; hearts: string[]; pinned: boolean; saved: boolean
}
export type Plan = Entry & {
  name: string; startsAt: string; details: string; going: Person[]
}
export type Room = {
  id: string; name: string; icon: string; owner: string; members: Person[]; starter: boolean
  notes: Note[]; plans: Plan[]; seen: string; pending?: boolean; spaceUri: string | null
  profile?: Person & { social: string; music?: string; spotify?: string }
  prints?: { spot: 'lamp' | 'mantel'; image: string; alt: string; title: string; href: string }[]
  musky?: [string, string, string]
  magazine?: string
  television?: string
  movies?: boolean
  messages?: (Entry & { text: string; knock: boolean; answer?: boolean })[]
  voices?: string[]; announcing?: boolean
  pins?: { author: Person; lat: number; lon: number; until: number }[]
}
export type Personal = {
  seats?: string[]; contacts?: Contact[]; passkeys?: boolean; onboarding?: boolean; card?: string; audioDisabled?: boolean
  videoInvite?: { id: string; room: string; username: string }
  mail?: { peer: string; fingerprint: string; ready: number }
  sonic?: Mailbox[]
  contact?: boolean
  canCheckHosting?: boolean
  storage?: { used: number; limit: number; lounge: number; former: number; cards: number; mail: number }
  waiting?: { mine: string; theirs: string; echo?: string; host: Person; meetOnly: number; phrase?: string; scanned: number }
  offer?: { mine: string; theirs?: string; code: string; visitor?: Person; listening: number; confirmation?: string; meetOnly: number; phrase?: string; proof?: string }
  met?: (Contact & { username: string; sender: string | null; accepted: number })[]
  cardAudience?: CardAudience; feedAudience?: FeedAudience; feedDepth?: number; social?: string
  shared?: (Contact & { social?: string })[]
  cabin?: { mine: boolean; visit: boolean; card?: string }
  echoes?: (Person & { social: string; echo: number })[]
  photos?: {
    authorized: boolean; invitees: string[]; saved: string[]
    request?: { id: string; step: 'ask' | 'capture' | 'review' | 'approved' | 'saving'; mine: boolean; peer: Person; withDid: boolean }
  }
}
export type Home = {
  me: Person & { did: string | null }; rooms: Room[]; oauth: boolean
  personal?: Personal
  spaces?: { connected: boolean; unavailable: number }
}
type Result = Home & { selected?: string; token?: string; inviter?: Person; meetOnly?: boolean }
export type Run = (action: string, data?: object) => Promise<Result | undefined>

export function recent(room: Room) {
  return room.notes.flatMap(n => [n, ...n.replies]).concat(
    room.plans.map(plan => ({ ...plan, text: plan.name })),
  ).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function unread(room: Room, id: string) {
  const seen = Date.parse(room.seen)
  const now = Date.now()
  return recent(room).filter(item => {
    const at = Date.parse(item.createdAt)
    return item.author.id !== id && at > seen && at <= now
  }).length
}

export async function request(path: string, data?: object) {
  const response = await fetch('/api/' + path, data && {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  })
  const result = await response.json()
  if (!response.ok) {
    if (response.status === 401) sessionChanged()
    throw new Error(result.error)
  }
  return result
}

export function useHome(invited: boolean, outside = false) {
  const path = outside ? 'home?party=1' : 'home'
  const [home, setHome] = useState<Home>()
  const [error, setError] = useState('')
  const [offline, setOffline] = useState(false)
  const [selected, setSelected] = useState(() => {
    if (outside) return null
    const room = new URLSearchParams(location.hash.slice(1)).get('room')
    if (location.pathname === '/lounge' && room) sessionStorage.setItem('den', room)
    return sessionStorage.getItem('den') || localStorage.getItem('room')
  })
  const version = useRef(0)
  const writing = useRef(false)
  const [busy, setBusy] = useState(false)
  const personal = !!home?.personal
  const room = home?.rooms.find(r => r.id === selected) ??
    (personal ? home?.rooms.find(r => r.id === 'badgernomad') : home?.rooms[0])

  const select = useCallback((id: string) => {
    if (personal) sessionStorage.setItem('den', id)
    else localStorage.setItem('room', id)
    setSelected(id)
    window.scrollTo(0, 0)
  }, [personal])

  useEffect(() => {
    const start = outside ? request(path) : request('start', { invited })
    start.then(setHome, e => setError(e.message))
  }, []) // The fragment only affects guest creation, not later navigation.

  const active = !!home
  const connected = home?.spaces?.connected
  const here = room?.announcing ? room.id : ''
  useEffect(() => {
    if (!active) return
    let refreshing = false
    let dirty = false
    let disposed = false
    let retry: number | undefined
    function failed() {
      ++version.current
      setOffline(true)
      setHome(h => h && (h.personal ? { ...h, rooms: [], personal: {} } :
        { ...h, rooms: h.rooms.filter(r => !r.spaceUri) }))
    }
    async function refresh() {
      if (document.hidden || disposed) return
      if (refreshing) { dirty = true; return }
      clearTimeout(retry)
      if (writing.current) {
        retry = window.setTimeout(refresh, 150)
        return
      }
      refreshing = true
      const at = ++version.current
      try {
        const result = await request(path)
        if (disposed || at !== version.current) return
        setHome(result)
        setOffline(false)
      } catch {
        if (!disposed && at === version.current) {
          failed()
          if (personal) retry = window.setTimeout(refresh, 5000)
        }
      } finally {
        refreshing = false
        if (dirty) { dirty = false; void refresh() }
      }
    }
    if (personal) {
      const stop = subscribe(outside ? 'party' : 'home', refresh, failed, here)
      return () => { disposed = true; clearTimeout(retry); stop() }
    }
    const timer = window.setInterval(refresh, connected ? 30_000 : 6000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [active, connected, personal, here, outside, path])

  const run: Run = useCallback(async (action, data) => {
    if (writing.current) return
    ++version.current
    writing.current = true
    setBusy(true)
    setError('')
    try {
      const result: Result = await request(`do/${action}${outside ? '?party=1' : ''}`, { room: room?.id, ...data })
      setHome(result)
      setOffline(false)
      if (result.selected) select(result.selected)
      return result
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
      writing.current = false
    }
  }, [room?.id, select, outside])

  const hasUnread = !personal && room && home && unread(room, home.me.id) > 0
  useEffect(() => {
    if (hasUnread && !busy && !error) void run('seen')
  }, [run, busy, hasUnread, error])
  return { home, room, run, select, busy, error, setError, offline }
}
