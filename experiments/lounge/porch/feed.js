// This site has no Subkey session. Only request the handle's public feed;
// open posts, including media and quoted posts, on Bluesky itself.
const handle = 'badgernomad.lounge.fyi'
const status = document.getElementById('status')
const feed = document.getElementById('feed')
const dates = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

function element(tag, text, className) {
  const node = document.createElement(tag)
  if (text) node.textContent = text
  if (className) node.className = className
  return node
}

function entry({ post, reason }) {
  const repost = reason?.$type === 'app.bsky.feed.defs#reasonRepost'
  const author = post?.author
  const publisher = repost ? reason.by : author
  if (publisher?.handle !== handle || publisher.labels?.length || !author?.handle ||
      author.labels?.length || post.labels?.length || typeof post.record?.text !== 'string') return
  if (!/^did:(plc|web):[a-z0-9.-]+$/i.test(author.did)) return
  const prefix = `at://${author.did}/app.bsky.feed.post/`
  if (!post.uri?.startsWith(prefix)) return
  const key = post.uri.slice(prefix.length)
  if (!/^[a-z0-9_~-]+$/i.test(key)) return

  const article = element('article')
  const link = element('a')
  link.href = `https://bsky.app/profile/${author.did}/post/${key}`
  link.target = '_blank'
  link.rel = 'noreferrer'
  const meta = element('div', '', 'author')
  const by = repost ? `Reposted by Barry · @${author.handle}` : 'Barry'
  meta.append(element('strong', `${by} ↗`))
  const date = new Date(repost ? reason.indexedAt : post.record.createdAt)
  if (Number.isFinite(+date)) {
    const time = element('time', dates.format(date))
    time.dateTime = date.toISOString()
    meta.append(time)
  }
  link.append(meta)
  if (post.record.text) link.append(element('p', post.record.text))
  const media = post.embed?.media ?? post.embed
  const preview = media?.external ?? media?.images?.[0]
  if (preview?.thumb?.startsWith('https://cdn.bsky.app/img/feed_thumbnail/')) {
    const image = element('img')
    image.alt = preview.alt ?? ''
    image.loading = 'lazy'
    image.onerror = () => image.remove()
    image.src = preview.thumb
    link.append(image)
  }
  if (preview?.title) link.append(element('b', preview.title))
  else if (!post.record.text) link.append(element('b', 'View media on Bluesky ↗'))
  article.append(link)
  return article
}

async function load() {
  status.textContent = 'Loading public posts…'
  try {
    const query = new URLSearchParams({ actor: handle, filter: 'posts_no_replies', limit: '20' })
    const response = await fetch(`https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?${query}`, {
      credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) throw new Error()
    const data = await response.json()
    for (const item of data.feed) {
      const article = entry(item)
      if (article) feed.append(article)
    }
    if (feed.childElementCount) status.hidden = true
    else status.textContent = 'No recent public posts.'
  } catch {
    status.textContent = 'Couldn’t load posts. Use the profile link to read them on Bluesky.'
  }
}

void load()
