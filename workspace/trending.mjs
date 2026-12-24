import { SaxesParser } from 'saxes'
import { download } from './reading.mjs'

const source = 'https://github.com/trending/python?since=monthly'
const cooldown = 15 * 60_000
const repository = /^\/[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){0,38}\/(?!\.{1,2}$)[a-z0-9._-]{1,100}$/i

function count(text) {
  if (!/^(?:0|[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+)$/.test(text)) return null
  const value = Number(text.replaceAll(',', ''))
  return Number.isSafeInteger(value) ? value : null
}

// GitHub's ranking starts at the repository heading, after the action buttons.
// Read only that fragment. Discard contributor images, including HTML void tags.
function readRow(row) {
  const start = row.search(/<h2[\s>]/)
  if (start < 0 || row.length > 64_000) throw new Error('Missing repository')
  const item = { description: '', language: '', starsThisMonth: null, stars: null }
  const stack = []
  const parser = new SaxesParser({ fragment: true })
  parser.ENTITIES.nbsp = ' '
  parser.on('opentag', ({ name, attributes }) => {
    if (stack.length >= 32 || ['script', 'style', 'template', 'article'].includes(name)) throw new Error('Unexpected markup')
    stack.push({ name, attributes, text: '' })
  })
  parser.on('text', text => {
    if (stack.length) stack.at(-1).text += text
  })
  parser.on('closetag', () => {
    const { name, attributes: { href, itemprop }, text } = stack.pop()
    const parent = stack.at(-1)
    if (parent) parent.text += text
    // A description may contain links or spans. Only its text is relevant.
    if (stack.some(tag => tag.name === 'p')) return
    const value = text.replace(/\s+/g, ' ').trim()
    if (name === 'a' && parent?.name === 'h2') {
      if (item.name || !repository.test(href) || value.replace(/\s*\/\s*/, '/') !== href.slice(1)) {
        throw new Error('Invalid repository')
      }
      item.name = href.slice(1)
      item.url = `https://github.com${href}`
    } else if (name === 'a' && href === `/${item.name}/stargazers`) {
      item.stars = count(value)
    } else if (name === 'p' && !/[<>\p{Cc}\p{Bidi_Control}]/u.test(value)) {
      const plain = value.replace(/(?:(?:[a-z][\w+.-]{0,20}:)?\/\/|www\.)\S+/gi, '').replace(/\s+/g, ' ').trim()
      item.description = Array.from(plain).slice(0, 350).join('')
    } else if (name === 'span' && itemprop === 'programmingLanguage') {
      if (value !== 'Python') throw new Error('Unexpected language')
      item.language = value
    } else if (name === 'span') {
      const monthly = value.match(/^([\d,]+) stars? this month$/)
      if (monthly) item.starsThisMonth = count(monthly[1])
    }
  })
  parser.write(row.slice(start).replace(/<img\b[^<>]*>/g, '')).close()
  if (!item.name) throw new Error('Missing repository link')
  return item
}

function rankings(html) {
  const items = []
  const tags = /<!--|<(script|style|template|article)(?=[\s>])/g
  let match
  while ((match = tags.exec(html))) {
    const close = match[1] ? `</${match[1]}>` : '-->'
    const end = html.indexOf(close, tags.lastIndex)
    if (end < 0) throw new Error('Incomplete page')
    tags.lastIndex = end + close.length
    if (match[1] !== 'article') continue
    const row = html.slice(match.index, end)
    if (!/^<article\s+class="Box-row"\s*>/.test(row)) continue
    // A missing or duplicated row would change the ranks of all its successors.
    const item = readRow(row)
    if (items.some(other => other.name.toLowerCase() === item.name.toLowerCase())) throw new Error('Duplicate repository')
    items.push(item)
    if (items.length === 25) break
  }
  if (!items.some(item => item.starsThisMonth !== null)) throw new Error('Missing monthly rankings')
  return items
}

export function trendingSource(get = fetch, now = Date.now) {
  let pending, snapshot, attempted
  async function load() {
    try {
      const items = rankings(await download(get, source, AbortSignal.timeout(8_000), 1_500_000))
      attempted = now()
      snapshot = { items, checked: attempted }
    } catch {
      attempted = now()
      snapshot = snapshot?.items.length ? { ...snapshot, failed: true } : { items: [], checked: attempted, failed: true }
    }
    return snapshot
  }
  return async function trending(action) {
    if (action !== 'load') return
    if (pending) return pending
    if (snapshot && now() - attempted < cooldown) return snapshot
    pending = load().finally(() => { pending = undefined })
    return pending
  }
}
