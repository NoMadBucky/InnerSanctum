import { download } from './reading.mjs'

// The public Discover generator still uses its original "whats-hot" record key.
const generator = 'at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.generator/whats-hot'
const endpoint = 'https://public.api.bsky.app/xrpc/app.bsky.feed.getFeed?'
  + new URLSearchParams({ feed: generator, limit: '40' })

export const blueskyLinks = [
  ['Bluesky Following', 'https://bsky.app/', 'Open your timeline and choose Following.'],
  ['My posts', 'https://bsky.app/profile/badgernomad.lounge.fyi', 'Open your Bluesky profile.'],
  ['Bluesky account', 'https://bsky.app/settings/account', 'Review your account settings.'],
]

const clean = (s, max) => typeof s === 'string' ? s.trim().slice(0, max) : ''
const count = n => Number.isSafeInteger(n) && n >= 0 ? n : 0
const unlabeled = labels => labels == null || (Array.isArray(labels) && !labels.length)

function discover({ feed }) {
  if (!Array.isArray(feed)) throw new Error()
  const posts = new Map()
  for (const row of feed) {
    const { author, record, uri, labels, likeCount, replyCount } = row?.post ?? {}
    if (!author || record?.$type !== 'app.bsky.feed.post' || record.reply || row.reason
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

// Shared public data only. A refresh can bypass the five-minute cache after
// 30 seconds. Keep a previous result visibly dated if Bluesky is unavailable.
export function blueskySource(get = fetch, now = Date.now) {
  let snapshot, pending, attempted
  return async action => {
    if (pending) return pending
    if (snapshot && now() - attempted < (action === 'refresh' || snapshot.failed ? 30_000 : 300_000)) return snapshot
    attempted = now()
    pending = download(get, endpoint, AbortSignal.timeout(12_000), 2_000_000)
      .then(body => ({ posts: discover(JSON.parse(body)), checked: now() }))
      .catch(() => ({ posts: [], ...snapshot, failed: true }))
      .then(result => (snapshot = result))
      .finally(() => { pending = undefined })
    return pending
  }
}
