import { DurableObject } from 'cloudflare:workers'
import { Counter, countRequest, radarRequest } from './counts.mjs'
import { Broadcasts } from './signals.mjs'
import { Membership, failure, origin } from './membership.mjs'

export class DoorCounts extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    // The existing counter name is fixed across releases. All membership
    // decisions use one transaction domain, never a browser-supplied ID.
    if (ctx.id.equals(env.COUNTS.idFromName('subkey'))) {
      this.members = new Membership(ctx.storage, env)
      this.counter = new Counter(ctx.storage.sql, () => this.radar())
    }
  }
  async schedule(next) {
    if (!next) return
    const alarm = await this.ctx.storage.getAlarm()
    if (!alarm || next < alarm) await this.ctx.storage.setAlarm(next)
  }
  async summary(key) {
    if (key) await this.schedule(Date.now() + 3_600_000)
    return this.counter.summary(key)
  }
  async alarm() {
    if (!this.members) return this.schedule(new Broadcasts(this.ctx.storage.sql).prune())
    const visit = this.counter.summary(null).visitors && Date.now() + 3_600_000
    const deadlines = [visit, this.members.store.signals.prune(), this.members.prune()].filter(Boolean)
    if (deadlines.length) await this.schedule(Math.min(...deadlines))
  }
  radar() { return this.members.store.radar() }
  async fetch(request) {
    const path = new URL(request.url).pathname
    try {
      if (path === '/api/contact' && request.method === 'POST') await this.schedule(Date.now() + 3_600_000)
      const response = await this.members.handle(request)
      if (path === '/api/nearby') {
        await this.schedule(this.members.store.signals.prune())
      } else if ((request.method === 'POST' && !['/api/contact', '/api/den/movie-access'].includes(path)) || path === '/oauth/callback') {
        this.members.store.changed?.()
        await this.schedule(Date.now() + 120_000)
      }
      return response
    } catch (error) {
      return failure(error)
    }
  }
}

export default {
  fetch(request, env) {
    const url = new URL(request.url)
    if (url.origin !== origin) return new Response(null, { status: 403 })
    const path = url.pathname
    if (['/party/', '/party/terms.html', '/party/contact.html'].includes(path)) {
      return Response.redirect(`${origin}${path.slice(6)}`, 303)
    }
    const club = env.COUNTS.getByName('subkey')
    if (path === '/radar') return radarRequest(request, club)
    if (path === '/counts') return countRequest(request, club)
    if (path === '/lounge' || path === '/client-metadata.json' || path === '/photos-client-metadata.json' ||
        /^\/(api|oauth|updates|polo|voice|video)\//.test(path)) return club.fetch(request)
    return env.ASSETS.fetch(request)
  },
}
