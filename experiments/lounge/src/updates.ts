import { sessionChanged } from './signOut'

// A quiet room needs no HTTP polls. Refresh after every (re)connection to
// cover changes between fetching the initial state and subscribing.
export function subscribe(path: 'home' | 'party' | 'mix', refresh: () => void, offline: () => void, here = '') {
  let socket: WebSocket | undefined
  let retry: number | undefined
  let wait = 1000
  function close() {
    clearTimeout(retry)
    const previous = socket
    socket = undefined
    previous?.close()
  }
  function connect() {
    if (document.hidden) return close()
    if (socket) return
    clearTimeout(retry)
    const ws = socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/updates/${path}`)
    ws.onopen = () => {
      if (ws !== socket) return
      wait = 1000
      if (here) ws.send(here)
      refresh()
    }
    ws.onmessage = event => {
      if (ws !== socket) return
      if (event.data === 'ping') ws.send('pong')
      if (event.data === 'changed') refresh()
    }
    ws.onclose = event => {
      if (ws !== socket) return
      socket = undefined
      if (event.code === 4001) return sessionChanged()
      offline()
      retry = window.setTimeout(connect, wait)
      wait = Math.min(wait * 2, 30_000)
    }
  }
  document.addEventListener('visibilitychange', connect)
  window.addEventListener('pagehide', close)
  window.addEventListener('pageshow', connect)
  window.addEventListener('online', connect)
  connect()
  return () => {
    close()
    document.removeEventListener('visibilitychange', connect)
    window.removeEventListener('pagehide', close)
    window.removeEventListener('pageshow', connect)
    window.removeEventListener('online', connect)
  }
}
