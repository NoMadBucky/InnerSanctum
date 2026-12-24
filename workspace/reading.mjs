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
  ['Local LLM', 'local LLM, local inference, local language model, on-device AI, Unsloth, llama.cpp, MLX, GGUF, quantization, Apple silicon',
    'Inner Sanctum: use local Unsloth only. Next: verify streaming, Stop and lock with a dedicated inference-only key and synthetic text. Then evaluate answers against reviewed project summaries and excerpts, measure responsiveness and review proposed actions before saving. Plan: workspace/local-llm.md.'],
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

async function hackerStories(get, signal, list) {
  const json = async path => JSON.parse(await download(get, `${firebase}${path}.json`, signal, 256_000))
  const ids = (await json(list)).slice(0, 30)
  if (!ids.length || !ids.every(id => Number.isSafeInteger(id) && id > 0)) throw new Error()
  // Keep the first ranked discussion for a URL, including when saving it.
  const items = new Map()
  for (let i = 0; i < ids.length; i += 6) {
    const group = await Promise.allSettled(ids.slice(i, i + 6).map(async (id, offset) => {
      const story = await json(`item/${id}`)
      const title = line(story.title)
      if (!title || story.dead || story.deleted || story.id !== id || !Number.isSafeInteger(story.time)) throw new Error()
      const discussion = `https://news.ycombinator.com/item?id=${id}`
      return { source: hn, rank: i + offset + 1, title, url: webLink(story.url) ?? discussion, discussion, published: story.time * 1000,
        comments: Number.isSafeInteger(story.descendants) ? story.descendants : 0 }
    }))
    for (const { status, value } of group) {
      if (status === 'fulfilled' && !items.has(value.url)) items.set(value.url, value)
    }
  }
  if (!items.size) throw new Error()
  return [...items.values()]
}

// Public responses only. Retain the last successful snapshot for each
// publisher independently and coalesce clicks across the two listeners.
export function readingSource(get = fetch, now = Date.now) {
  const cache = new Map(), pending = new Map()
  const opml = readFileSync(new URL('./barry-feeds.opml', import.meta.url), 'utf8')
  async function refresh([source, key], automatic) {
    if (pending.has(key)) return pending.get(key)
    const previous = cache.get(key)
    if (previous && now() - previous.attempted < (automatic && !previous.failed ? 300_000 : 30_000)) return
    const signal = AbortSignal.timeout(15_000)
    const job = source === hn ? hackerStories(get, signal, key)
      : download(get, key, signal, 5_000_000).then(xml => parseFeed(xml, source))
    const request = job.then(items => cache.set(key, { items, checked: now(), attempted: now() }))
      .catch(() => cache.set(key, { ...previous, failed: true, attempted: now() }))
      .finally(() => pending.delete(key))
    pending.set(key, request)
    return request
  }
  return async (action, session) => {
    if (!['list', 'home', 'feeds', 'hn', 'hn-new', 'all'].includes(action)) return
    // Share the public caches, but keep one selected list per signed-in tab.
    // The same URL can have different discussions on Top and New.
    const order = action === 'hn' ? 'top' : action === 'hn-new' ? 'new' : session.hnOrder ?? 'top'
    const hacker = [hn, order === 'new' ? 'newstories' : 'topstories']
    const sources = [...feeds, hacker]
    const requested = { list: [], home: feeds, feeds, all: sources }[action] ?? [hacker]
    await Promise.all(requested.map(source => refresh(source, action === 'home')))
    const groups = sources.map(([source, key]) => ({ source, items: [], ...cache.get(key) }))
    session.hnOrder = order
    groups.at(-1).order = order
    // Keep alternate publisher entries for the same URL. A filtered view
    // may save a different title or discussion from the combined list.
    session.stories = groups.flatMap(group => group.items).sort((a, b) => b.published - a.published)
    return { groups, opml, accounts: [
      ['Leaflet Reader', 'https://leaflet.pub/reader', 'Read subscriptions and authors you follow.'],
      ['Reading Room', 'https://reading.lounge.fyi/g/reading.lounge.fyi', 'Open the private Space with a permitted account.'],
    ] }
  }
}
