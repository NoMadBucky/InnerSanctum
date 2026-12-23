import { SaxesParser } from 'saxes'
import { readFileSync } from 'node:fs'
import { webLink } from './planning.mjs'

// Only these reviewed URLs are request destinations. Article links are for
// the owner to open; neither feed XML nor a browser can add a fetch target.
export const feeds = [
  ['Simon Willison', 'https://simonwillison.net/atom/everything/'],
  ['EFF Deeplinks', 'https://www.eff.org/rss/updates.xml'],
  ['Joe Bissonnette · JB', 'https://mojo123456.substack.com/feed'],
  ['Schneier on Security', 'https://www.schneier.com/feed/atom/'],
  ['404 Media', 'https://www.404media.co/rss/'],
  ['One Useful Thing', 'https://www.oneusefulthing.org/feed'],
  ['The Weekly Dish', 'https://andrewsullivan.substack.com/feed'],
  ['Pluralistic', 'https://pluralistic.net/feed/'],
]
const hn = 'Hacker News'
const firebase = 'https://hacker-news.firebaseio.com/v0/'

export const suggestions = [
  ['ATProto Spaces', 'ATProto Spaces, AT Protocol Spaces, Atmospheric Groups, permissioned data'],
  ['Atmosphere & ATProto', 'Atmosphere, ATProto, AT Protocol, Bluesky, Leaflet'],
]

export async function download(get, url, signal, limit) {
  const response = await get(url, {
    method: 'GET', credentials: 'omit', redirect: 'error', cache: 'no-store', signal,
  })
  if (response.status !== 200 || response.redirected || Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel()
    throw new Error('Source unavailable')
  }
  const chunks = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.length
    if (size > limit) throw new Error('Response too large')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

const line = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, 500) : ''

export function parseFeed(xml, source) {
  const parser = new SaxesParser()
  const items = []
  let depth = 0, entry, field, value
  parser.on('doctype', () => { throw new Error('Unsupported document type') })
  parser.on('opentag', ({ name, attributes }) => {
    if (++depth > 80) throw new Error('Feed is too deeply nested')
    if (!entry && (name === 'entry' || name === 'item')) entry = { depth }
    else if (entry && depth === entry.depth + 1) {
      field = name
      value = ''
      if (name === 'link' && (!attributes.rel || attributes.rel === 'alternate') && attributes.href) {
        entry.href = attributes.href
      }
    }
  })
  const append = chunk => {
    if (field && value.length < 4096) value += chunk.slice(0, 4096 - value.length)
  }
  parser.on('text', append)
  parser.on('cdata', append)
  parser.on('closetag', () => {
    if (entry && depth === entry.depth + 1) {
      if (['title', 'published', 'updated', 'pubDate', 'dc:date', 'link'].includes(field)) entry[field] = value.trim()
      field = undefined
    } else if (entry && depth === entry.depth) {
      const title = line(entry.title)
      const url = webLink(entry.href || entry.link)
      const published = Date.parse(entry.published || entry.pubDate || entry['dc:date'] || entry.updated)
      if (title && url && Number.isFinite(published) && items.length < 30
          && (source !== 'EFF Deeplinks' || new URL(url).pathname.startsWith('/deeplinks/'))) {
        items.push({ source, title, url, published })
      }
      entry = undefined
    }
    depth--
  })
  parser.write(xml).close()
  if (!items.length) throw new Error('No dated headlines')
  return items
}

async function topStories(get, signal) {
  const json = async path => JSON.parse(await download(get, `${firebase}${path}.json`, signal, 256_000))
  const ids = (await json('topstories')).slice(0, 30)
  if (!ids.length || !ids.every(id => Number.isSafeInteger(id) && id > 0)) throw new Error()
  const items = []
  for (let i = 0; i < ids.length; i += 6) {
    const group = await Promise.allSettled(ids.slice(i, i + 6).map(async id => {
      const story = await json(`item/${id}`)
      const title = line(story.title)
      if (!title || story.dead || story.deleted || story.id !== id || !Number.isSafeInteger(story.time)) throw new Error()
      const discussion = `https://news.ycombinator.com/item?id=${id}`
      return { source: hn, title, url: webLink(story.url) ?? discussion, discussion, published: story.time * 1000,
        comments: Number.isSafeInteger(story.descendants) ? story.descendants : 0 }
    }))
    for (const item of group) if (item.status === 'fulfilled') items.push(item.value)
  }
  if (!items.length) throw new Error()
  return items
}

// Public responses only. Retain the last successful snapshot for each
// publisher independently and coalesce clicks across the two listeners.
export function readingSource(get = fetch, now = Date.now) {
  const cache = new Map(), pending = new Map()
  const sources = [...feeds, [hn]]
  const opml = readFileSync(new URL('./barry-feeds.opml', import.meta.url), 'utf8')
  async function refresh([source, url]) {
    if (pending.has(source)) return pending.get(source)
    if (cache.has(source) && now() - cache.get(source).attempted < 30_000) return
    const signal = AbortSignal.timeout(15_000)
    const job = url ? download(get, url, signal, 5_000_000).then(xml => parseFeed(xml, source)) : topStories(get, signal)
    const request = job.then(items => cache.set(source, { items, checked: now(), attempted: now() }))
      .catch(() => cache.set(source, { ...cache.get(source), failed: true, attempted: now() }))
      .finally(() => pending.delete(source))
    pending.set(source, request)
    return request
  }
  return async (action, session) => {
    if (!['list', 'feeds', 'hn', 'all'].includes(action)) return
    await Promise.all(sources.filter(([source]) => action === 'all' || action === (source === hn ? 'hn' : 'feeds')).map(refresh))
    const groups = sources.map(([source]) => ({ source, items: [], ...cache.get(source) }))
    session.stories = new Map(groups.flatMap(group => group.items.map(item => [item.url, item])))
    return { groups, opml, accounts: [
      ['Bluesky Following', 'https://bsky.app/', 'Open your timeline and choose Following.'],
      ['My posts', 'https://bsky.app/profile/badgernomad.lounge.fyi', 'Open your Bluesky profile.'],
      ['Leaflet Reader', 'https://leaflet.pub/reader', 'Read subscriptions and authors you follow.'],
      ['Reading Room', 'https://reading.lounge.fyi/g/reading.lounge.fyi', 'Open the private Space with a permitted account.'],
      ['Bluesky account', 'https://bsky.app/settings/account', 'Review your account settings.'],
    ] }
  }
}
