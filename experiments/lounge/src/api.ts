import { useCallback, useEffect, useRef, useState } from 'react'

export type Person = { id: string; name: string; avatar: string | null; did?: string | null }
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
}
export type Home = {
  me: Person & { did: string | null }; rooms: Room[]; oauth: boolean
  spaces?: { connected: boolean; unavailable: number }
}
type Result = Home & { selected?: string; token?: string }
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
    if (response.status === 401) location.reload()
    throw new Error(result.error)
  }
  return result
}

export function useHome(invited: boolean) {
  const [home, setHome] = useState<Home>()
  const [error, setError] = useState('')
  const [offline, setOffline] = useState(false)
  const [selected, setSelected] = useState(localStorage.getItem('room'))
  const version = useRef(0)
  const writing = useRef(false)
  const [busy, setBusy] = useState(false)
  const room = home?.rooms.find(r => r.id === selected) ?? home?.rooms[0]

  const select = useCallback((id: string) => {
    localStorage.setItem('room', id)
    setSelected(id)
    window.scrollTo(0, 0)
  }, [])

  useEffect(() => {
    request('start', { invited }).then(setHome, e => setError(e.message))
  }, []) // The fragment only affects guest creation, not later navigation.

  const active = !!home
  const connected = home?.spaces?.connected
  useEffect(() => {
    if (!active) return
    let refreshing = false
    async function refresh() {
      if (document.hidden || writing.current || refreshing) return
      refreshing = true
      const at = ++version.current
      try {
        const result = await request('home')
        if (at !== version.current) return
        setHome(result)
        setOffline(false)
      } catch {
        if (at === version.current) {
          setOffline(true)
          setHome(h => h && { ...h, rooms: h.rooms.filter(r => !r.spaceUri) })
        }
      } finally {
        refreshing = false
      }
    }
    const timer = window.setInterval(refresh, connected ? 30_000 : 6000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [active, connected])

  const run: Run = useCallback(async (action, data) => {
    if (writing.current) return
    ++version.current
    writing.current = true
    setBusy(true)
    setError('')
    try {
      const result: Result = await request(`do/${action}`, { room: room?.id, ...data })
      setHome({ me: result.me, rooms: result.rooms, oauth: result.oauth, spaces: result.spaces })
      setOffline(false)
      if (result.selected) select(result.selected)
      return result
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
      writing.current = false
    }
  }, [room?.id, select])

  const hasUnread = room && home && unread(room, home.me.id) > 0
  useEffect(() => {
    if (hasUnread && !busy && !error) void run('seen')
  }, [run, busy, hasUnread, error])
  return { home, room, run, select, busy, error, setError, offline }
}
