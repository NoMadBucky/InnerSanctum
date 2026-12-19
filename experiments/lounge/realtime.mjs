import { WebSocketServer } from 'ws'
import { channels } from './channels.mjs'

export function attachRealtime(server, store, site = null) {
  channels(server, store, site, WebSocketServer)
}
