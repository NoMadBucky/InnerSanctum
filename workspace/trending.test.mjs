import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { chromium } from 'playwright-core'
import { trendingSource } from './trending.mjs'

const source = 'https://github.com/trending/python?since=monthly'
const cooldown = 15 * 60_000

function article(name = 'Example-Team/Paper_1.py', monthly = '1,234 stars this month') {
  const [owner, repo] = name.split('/')
  return `<article class="Box-row">
    <button disabled>Star</button><a href="/wrong/first">Another link</a>
    <h2 class="h3"><a data-view-component="true" href="/${name}" class="Link">
      <svg><path d="M0 0"/></svg><span>${owner} /</span> ${repo}
    </a></h2>
    <p class="description">Tools &amp; tests&nbsp; &#x1f40d; <a href="https://bad.invalid">Docs</a></p>
    <div><span><span itemprop="programmingLanguage">Python</span></span>
      <a href="/${name}/stargazers"><svg/> 12,345</a>
      <a href="/${name}/forks">777</a>
      <span>Built by <a href="/author"><img src="https://bad.invalid/avatar"></a></span>
      <span class="float-sm-right"><svg/> ${monthly}</span>
    </div></article>`
}

const parse = html => trendingSource(async () => new Response(html), () => 42)('load')

test('Trending loads one fixed anonymous Python monthly page only on request, preserving GitHub order', async () => {
  const calls = []
  const page = Promise.withResolvers()
  let now = 0
  const load = trendingSource((...args) => {
    calls.push(args)
    return page.promise
  }, () => now)
  for (const action of [undefined, 'list', 'home', 'refresh', 'LOAD', source, { action: 'load' }]) {
    assert.equal(await load(action), undefined)
  }
  assert.equal(calls.length, 0)
  const first = load('load')
  const second = load('load')
  assert.equal(calls.length, 1)
  const [[url, { signal, ...options }]] = calls
  assert.equal(url, source)
  assert.ok(signal instanceof AbortSignal)
  assert.deepEqual(options, { method: 'GET', credentials: 'omit', redirect: 'error', cache: 'no-store' })
  now = 2000
  const decoy = article('wrong/hidden')
  page.resolve(new Response(`<!--${decoy}--><script>${decoy}</script><template>${decoy}</template>`
    + article('z/last', '1 star this month') + article()))
  const result = await first
  assert.deepEqual(await second, result)
  assert.deepEqual(result, { checked: 2000, items: [
    { name: 'z/last', url: 'https://github.com/z/last', description: 'Tools & tests 🐍 Docs', language: 'Python',
      starsThisMonth: 1, stars: 12345 },
    { name: 'Example-Team/Paper_1.py', url: 'https://github.com/Example-Team/Paper_1.py',
      description: 'Tools & tests 🐍 Docs', language: 'Python', starsThisMonth: 1234, stars: 12345 },
  ] })
  now += cooldown - 1
  assert.deepEqual(await load('load'), result)
  assert.equal(calls.length, 1)
})

test('successes and failures share a cooldown; failed refreshes retain the original snapshot and check time', async () => {
  let now = 0, calls = 0
  const load = trendingSource(async () => {
    calls++
    if (calls === 1) return new Response('blocked', { status: 429 })
    if (calls === 3) throw new Error('offline')
    if (calls === 4) return new Response('page changed')
    return new Response(article(`test/repo-${calls}`))
  }, () => now)
  const unavailable = await load('load')
  assert.deepEqual(unavailable, { items: [], failed: true, checked: 0 })
  now = cooldown - 1
  assert.deepEqual(await load('load'), unavailable)
  assert.equal(calls, 1)
  now++
  const good = await load('load')
  assert.equal(good.checked, cooldown)
  assert.equal(good.items[0].name, 'test/repo-2')
  for (const attempt of [3, 4]) {
    now = (attempt - 1) * cooldown
    const [a, b] = await Promise.all([load('load'), load('load')])
    assert.deepEqual(a, { ...good, failed: true })
    assert.deepEqual(b, a)
    now += cooldown - 1
    assert.deepEqual(await load('load'), a)
    assert.equal(calls, attempt)
  }
  now++
  const fresh = await load('load')
  assert.equal(fresh.checked, now)
  assert.equal(fresh.failed, undefined)
  assert.equal(fresh.items[0].name, 'test/repo-5')
})

test('untrusted links, ambiguous ranks, other sources and malformed pages fail closed', async () => {
  const row = article('org/repo')
  const invalid = ['https://bad.invalid/org/repo', '//bad.invalid/repo', 'javascript:alert(1)', '/org/repo/extra',
    '/org/repo#item', '/org/repo?key=1', '/org/%2e%2e', '/org/..', '/org/.', '/org\\repo', '/org--bad/repo',
    `/${'x'.repeat(40)}/repo`, `/org/${'x'.repeat(101)}`, '/org/other']
  const pages = invalid.map(path => row.replace('href="/org/repo"', `href="${path}"`))
  pages.push('', '<h1>Sign in</h1>', row.replace('href="/org/repo"', 'data-href="/org/repo"'),
    row.replace('</h2>', '<a href="/wrong/repo">wrong/repo</a></h2>'), row.replace('</article>', ''),
    row.replace('</h2>', '</h3>'), row.replace('Python', 'JavaScript'), row.replace('this month', 'today'),
    row + article('ORG/Repo'), row + '<article class="Box-row"><h2></h2></article>',
    row.replace('</p>', '<script>ignore()</script></p>'), row.replace('</p>', `${'<b>'.repeat(33)}${'</b>'.repeat(33)}</p>`),
    row.replace('Tools', 'x'.repeat(65_000)))
  for (const page of pages) assert.deepEqual(await parse(page), { items: [], checked: 42, failed: true })
})

test('optional fields stay plain, bounded and specific to this repository and month; rankings stop at 25', async () => {
  const rows = Array.from({ length: 30 }, (_, i) => article(`team/repo-${i}`))
  rows[0] = rows[0].replace('1,234', '0').replace('12,345', '0').replace('Tools', '🐍'.repeat(400))
  rows[1] = rows[1].replace(/<p .*?<\/p>/, '').replace(/<span itemprop.*?<\/span>/, '')
    .replace('/team/repo-1/stargazers', '/other/repo/stargazers').replace('1,234 stars this month', '')
  rows[2] = rows[2].replace('12,345', '9007199254740992').replace('1,234', '1,2').replace('Tools', '&lt;img src=x&gt;')
  rows[3] = rows[3].replace('12,345', '2.4k').replace('1,234', '-42').replace('Tools', 'Tools https://bad.invalid //bad.invalid')
  rows[4] = rows[4].replace('1,234 stars this month', '').replace('Tools', '<span>999 stars this month</span>')
  const result = await parse(rows.join(''))
  assert.deepEqual(result.items.map(item => item.name), Array.from({ length: 25 }, (_, i) => `team/repo-${i}`))
  const [first, missing, malformed, last] = result.items
  assert.equal(first.description, '🐍'.repeat(350))
  assert.equal(first.stars, 0)
  assert.equal(first.starsThisMonth, 0)
  assert.equal(missing.language, '')
  assert.equal(missing.description, '')
  assert.equal(malformed.description, '')
  assert.equal(last.description, 'Tools & tests 🐍 Docs')
  assert.equal(result.items[4].starsThisMonth, null)
  for (const item of [missing, malformed, last]) {
    assert.equal(item.stars, null)
    assert.equal(item.starsThisMonth, null)
  }
  assert.doesNotMatch(JSON.stringify(result), /bad\.invalid|<img|<svg|author|stargazers/)
})

test('redirects, denied requests and oversize declared or streamed responses never yield a ranking', async () => {
  const html = article()
  for (const response of [
    new Response(html, { status: 403 }), new Response(html, { status: 302 }),
    Object.defineProperty(new Response(html), 'redirected', { value: true }),
    new Response(html, { headers: { 'content-length': '2000000' } }),
    new Response(html + ' '.repeat(1_500_000)),
  ]) {
    const load = trendingSource(async () => response, () => 123)
    assert.deepEqual(await load('load'), { items: [], checked: 123, failed: true })
  }
})

const executablePath = process.env.CHROMIUM || chromium.executablePath()
const options = { skip: !existsSync(executablePath) && 'Set CHROMIUM to a local Chromium executable' }

test('the Home card loads on click, pages locally, shows stale results and ignores late responses after lock', options, async t => {
  const browser = await chromium.launch({ executablePath })
  t.after(() => browser.close())
  const page = await browser.newPage({ offline: true, locale: 'en-US' })
  page.setDefaultTimeout(5000)
  const asset = name => readFileSync(new URL(`./public/${name}`, import.meta.url), 'utf8')
  await page.setContent(`<main id="workspace"><div class="at-home"><div id="home-feeds">
    <section id="inbox-panel" hidden></section><section id="bluesky-panel" hidden></section><section id="headlines-panel"></section>
    <section id="trending-panel" aria-labelledby="trending-heading" hidden></section></div></div></main>`)
  for (const name of ['app', 'planning', 'home', 'trending']) await page.addStyleTag({ content: asset(`${name}.css`) })
  await page.evaluate(async code => {
    const { bindTrending } = await import(`data:text/javascript,${encodeURIComponent(code)}`)
    const element = (tag, text = '') => Object.assign(document.createElement(tag), { textContent: text })
    const icon = () => document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    window.controller = new AbortController()
    window.calls = []
    const request = async (url, fields, signal) => {
      window.calls.push([url, fields, signal === window.controller.signal])
      return { ok: true, json: () => new Promise(resolve => { window.reply = resolve }) }
    }
    bindTrending({ request, element, icon, signal: window.controller.signal })
  }, asset('trending.js'))
  const panel = page.getByRole('region', { name: 'GitHub Trending' })
  const button = name => panel.getByRole('button', { name, exact: true })
  const reply = result => page.evaluate(data => window.reply(data), result)
  const rows = panel.locator('li')
  const status = panel.getByRole('status')
  assert.ok(await panel.isVisible())
  assert.equal((await panel.boundingBox()).width, (await page.locator('#headlines-panel').boundingBox()).width)
  assert.match(await panel.innerText(), /Python · This month/)
  assert.equal(await panel.getByRole('link').getAttribute('href'), source)
  assert.deepEqual(await page.evaluate(() => window.calls), [])
  await button('Load rankings').click()
  assert.ok(await button('Load rankings').isDisabled())
  await reply({ items: [], checked: 1_799_999_100_000, failed: true })
  assert.match(await status.innerText(), /Rankings unavailable/)
  assert.equal(await rows.count(), 0)
  await button('Refresh').click()
  const items = Array.from({ length: 8 }, (_, i) => {
    const name = `demo/${i === 0 ? 'a'.repeat(100) : `repo-${i}`}`
    return { name, url: `https://github.com/${name}`, description: '<img src=x> plain text', language: 'Python',
      starsThisMonth: 1234, stars: 45678 }
  })
  const result = { items, checked: 1_800_000_000_000 }
  await reply(result)
  await button('Refresh').waitFor()
  assert.match(await status.innerText(), /Checked/)
  assert.equal(await rows.count(), 6)
  assert.match(await rows.first().innerText(), /<img src=x> plain text[\s\S]*1,234 stars this month/)
  assert.equal(await panel.locator('img').count(), 0)
  assert.equal(await rows.first().getByRole('link').getAttribute('href'), items[0].url)
  assert.equal(await panel.locator('a:not([target="_blank"][rel="noopener noreferrer"])').count(), 0)
  for (const width of [1440, 980, 760, 390, 320]) {
    await page.setViewportSize({ width, height: 680 })
    assert.ok(await panel.evaluate(node => node.scrollWidth <= node.clientWidth), `Trending at ${width}px`)
  }
  await button('Next').press('Enter')
  assert.equal(await rows.count(), 2)
  assert.equal(await panel.locator('ol').getAttribute('start'), '7')
  assert.match(await rows.first().innerText(), /demo\/repo-6/)
  await button('Previous').click()
  assert.deepEqual(await page.evaluate(() => window.calls), Array(2).fill(['/trending', { action: 'load' }, true]))
  await button('Refresh').click()
  await reply({ ...result, failed: true })
  assert.match(await status.innerText(), /stale rankings.*Checked/)
  await button('Refresh').click()
  await reply({ ...result, items: [{ ...items[0], url: 'https://bad.invalid/' }] })
  assert.equal(await rows.count(), 6)
  assert.match(await status.innerText(), /stale rankings/)
  await button('Refresh').click()
  const before = await panel.innerText()
  await page.evaluate(() => window.controller.abort())
  await reply({ ...result, items: items.slice(-1) })
  assert.equal(await panel.innerText(), before)
})
