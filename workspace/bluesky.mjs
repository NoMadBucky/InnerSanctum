import { download } from './reading.mjs'

// Keep the owner's public identity fixed even if their handle is reassigned.
const owner = 'did:plc:h265xwbc5m2suv5ne65yvujl'
const api = 'https://public.api.bsky.app/xrpc/'
// The public Discover generator still uses its original "whats-hot" record key.
const generator = 'at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.generator/whats-hot'

export const blueskyLinks = [
  ['Bluesky Following', 'https://bsky.app/', 'Open your timeline and choose Following.'],
  ['My posts', 'https://bsky.app/profile/badgernomad.lounge.fyi', 'Open your Bluesky profile.'],
  ['Bluesky account', 'https://bsky.app/settings/account', 'Review your account settings.'],
]

const clean = (s, max) => typeof s === 'string' ? s.trim().slice(0, max) : ''
const count = n => Number.isSafeInteger(n) && n >= 0 ? n : 0
const unlabeled = labels => labels == null || (Array.isArray(labels) && !labels.length)
const validDid = /^did:(?:plc:[a-z2-7]{24}|web:[A-Za-z0-9.-]{1,253})$/

function originals({ feed }, did) {
  if (!Array.isArray(feed)) throw new Error()
  const posts = new Map()
  for (const row of feed) {
    const { author, record, uri, labels, likeCount, replyCount } = row?.post ?? {}
    if (!author || (did && author.did !== did) || record?.$type !== 'app.bsky.feed.post' || record.reply || row.reply || row.reason
        || !unlabeled(labels) || !unlabeled(author.labels) || !unlabeled(record.labels?.values)) continue
    // A post links only to its author DID and record key on bsky.app. Ignore
    // arbitrary links, facets, avatars, embeds and quoted records.
    const match = typeof uri === 'string' && /^at:\/\/(did:(?:plc:[a-z2-7]{24}|web:[A-Za-z0-9.-]{1,253}))\/app\.bsky\.feed\.post\/([A-Za-z0-9_-]{1,64})$/.exec(uri)
    const text = clean(record.text, 3000)
    const handle = clean(author.handle, 253)
    const published = Date.parse(record.createdAt)
    if (!match || match[1] !== author.did || !text || !handle || !Number.isFinite(published) || posts.has(uri)) continue
    posts.set(uri, {
      url: `https://bsky.app/profile/${match[1]}/post/${match[2]}`,
      name: clean(author.displayName, 100), handle, text, published,
      likes: count(likeCount), replies: count(replyCount),
    })
    if (posts.size === 12) break
  }
  return [...posts.values()]
}

// Public follows and author feeds keep the reader separate from private
// Spaces authorization. Do not infer follows from likes, replies or reposts.
async function following(read, signal) {
  const authors = new Set()
  let cursor
  for (let page = 0; page < 2; page++) {
    const params = { actor: owner, limit: '100' }
    if (cursor) params.cursor = cursor
    const result = await read('graph.getFollows', params)
    if (result.subject?.did !== owner || !Array.isArray(result.follows) || result.follows.length > 100) throw new Error()
    for (const author of result.follows) {
      if (typeof author?.did === 'string' && validDid.test(author.did) && author.did !== owner
          && unlabeled(author.labels)) authors.add(author.did)
    }
    if (result.cursor != null && (typeof result.cursor !== 'string' || result.cursor.length > 2048)) throw new Error()
    cursor = result.cursor
    if (!cursor) break
  }
  const posts = []
  let fetched = 0
  const queue = authors.values()
  async function worker() {
    for (const actor of queue) {
      if (signal.aborted) break
      try {
        const data = await read('feed.getAuthorFeed', { actor, filter: 'posts_no_replies', limit: '8' }, 512_000)
        posts.push(...originals(data, actor))
        fetched++
      } catch { /* A single missing author should not hide the rest. */ }
    }
  }
  await Promise.all(Array.from({ length: Math.min(6, authors.size) }, worker))
  if (authors.size && !fetched) throw new Error()
  posts.sort((a, b) => b.published - a.published || a.url.localeCompare(b.url))
  return { posts: posts.slice(0, 12), partial: !!cursor || fetched !== authors.size }
}

// Coalesce requests and cache each view independently. A Discover snapshot
// can never populate Following, even when the follow list is unavailable.
function cached(load, now) {
  let snapshot, pending, attempted
  return async action => {
    if (pending) return pending
    if (snapshot && now() - attempted < (action === 'refresh' || snapshot.failed || snapshot.partial ? 30_000 : 300_000)) return snapshot
    attempted = now()
    pending = load()
      .then(result => ({ ...result, checked: now() }))
      .catch(() => ({ posts: [], ...snapshot, failed: true }))
      .then(result => (snapshot = result))
      .finally(() => { pending = undefined })
    return pending
  }
}

export function blueskySource(get = fetch, now = Date.now) {
  function reader(signal) {
    return async (method, params, max = 2_000_000) => {
      const url = `${api}app.bsky.${method}?${new URLSearchParams(params)}`
      return JSON.parse(await download(get, url, signal, max))
    }
  }
  const discover = cached(async () => {
    const read = reader(AbortSignal.timeout(12_000))
    return { posts: originals(await read('feed.getFeed', { feed: generator, limit: '40' })) }
  }, now)
  const followed = cached(() => {
    const deadline = AbortSignal.timeout(15_000)
    return following(reader(deadline), deadline)
  }, now)
  // Older dashboard tabs only know Discover.
  return (action, feed = 'discover') => feed === 'following' ? followed(action)
    : feed === 'discover' ? discover(action) : undefined
}
