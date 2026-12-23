import { passwordItem } from './keychain.mjs'

// Accept scoped account/user tokens and the legacy 40-character format.
// Reject recognizable global keys and Wrangler OAuth credentials locally.
const credential = /^([a-f0-9]{32}):((?:cfat_|cfut_)[A-Za-z0-9_-]{40,251}|(?!cfk_|cfoat_|[a-f0-9]{40}$)[A-Za-z0-9_-]{40})$/
const storage = passwordItem('local.innersanctum.workspace.cloudflare', 'inventory', credential)
const interval = 30_000
const text = value => typeof value === 'string' ? value.trim().slice(0, 256) : ''
const date = value => Date.parse(text(value)) || undefined
const status = (value, allowed) => allowed.includes(value) ? value : 'unknown'

// Only these account-scoped list operations may reach Cloudflare. Project
// settings, deployment logs, IPs, bindings and script bodies stay out of the
// snapshot. In particular, never follow pagination URLs supplied by an API.
function lists(account) {
  const root = `/accounts/${account}`
  return {
    domains: {
      path: '/zones', params: { 'account.id': account }, size: 50,
      row(zone) {
        if (zone.account?.id !== account) throw new Error('Account mismatch')
        return { name: text(zone.name), state: zone.paused ? 'paused'
          : status(zone.status, ['active', 'initializing', 'pending', 'moved', 'deactivated']) }
      },
    },
    workers: {
      path: `${root}/workers/workers`, size: 100,
      row: worker => ({ name: text(worker.name), updated: date(worker.updated_on) }),
    },
    hosts: {
      path: `${root}/workers/domains`,
      row: host => ({ name: text(host.hostname), detail: text(host.service), state: host.enabled === false ? 'disabled' : '' }),
    },
    pages: {
      path: `${root}/pages/projects`, size: 10,
      row: project => ({
        name: text(project.name), detail: text(project.subdomain),
        state: status(project.latest_deployment?.latest_stage?.status, ['active', 'canceled', 'failure', 'idle', 'success', 'skipped']),
      }),
    },
    tunnels: {
      path: `${root}/cfd_tunnel`, params: { is_deleted: 'false' }, size: 50,
      row(tunnel) {
        if (tunnel.account_tag && tunnel.account_tag !== account) throw new Error('Account mismatch')
        return { name: text(tunnel.name), state: status(tunnel.status, ['healthy', 'inactive', 'degraded', 'down']) }
      },
    },
  }
}

async function envelope(response) {
  const chunks = []
  let bytes = 0
  for await (const chunk of response.body) {
    bytes += chunk.length
    if (bytes > 4 * 1024 * 1024) throw new Error('Oversized page')
    chunks.push(chunk)
  }
  const body = JSON.parse(Buffer.concat(chunks).toString())
  if (body?.success !== true || !Array.isArray(body.result)) throw new Error('Invalid response')
  return body
}

// One in-memory snapshot and one refresh at a time across both listeners.
// No scheduled work on the Mac: checks are driven by visible, signed-in tabs.
export function cloudflareSource({ keychain = storage, transport = fetch, now = Date.now } = {}) {
  let pending, cached, expires, retryAt = 0
  function forget() {
    clearTimeout(expires)
    cached = undefined
  }

  async function collect({ path, params, row, size }, token, signal) {
    const items = []
    try {
      for (let page = 1; page <= 10; page++) {
        signal.throwIfAborted()
        if (now() < retryAt) return { error: 'limited' }
        const url = new URL(`https://api.cloudflare.com/client/v4${path}`)
        url.search = new URLSearchParams(params)
        if (size) {
          url.searchParams.set('page', page)
          url.searchParams.set('per_page', size)
        }
        const response = await transport(url.href, {
          method: 'GET', redirect: 'error', signal,
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        })
        if (!response.ok) {
          await response.body?.cancel()
          if (response.status === 429) {
            const retry = Number(response.headers.get('Retry-After'))
            retryAt = Math.max(retryAt, now() + 1000 * (retry > 0 ? retry : 300))
            return { error: 'limited' }
          }
          return { error: [400, 401, 403].includes(response.status) ? 'permission' : 'unavailable' }
        }
        const { result, result_info: info } = await envelope(response)
        if (result.length > (size ?? 1000)) throw new Error('Unexpected page size')
        for (const resource of result) {
          const item = row(resource)
          if (!item.name) throw new Error('Missing name')
          items.push(item)
        }
        const more = info?.total_pages != null ? page < info.total_pages
          : info?.total_count != null ? items.length < info.total_count : size && result.length === size
        if (!more || !size || page === 10 || !result.length) {
          items.sort((a, b) => a.name.localeCompare(b.name))
          return { items, checked: now(), partial: !!more }
        }
      }
    } catch {
      return { error: 'unavailable' }
    }
  }

  async function run(input, signal) {
    signal.throwIfAborted()
    const connecting = input.action === 'connect'
    if (input.action === 'disconnect') {
      await keychain.remove()
      forget()
      return { connected: false }
    }
    if (!connecting && cached && (now() < retryAt || now() - cached.at < (input.action === 'refresh' ? 5000 : interval))) {
      return cached.snapshot
    }
    let value
    if (connecting) {
      if (typeof input.account !== 'string' || typeof input.token !== 'string') return { error: 'invalid' }
      value = `${input.account.trim().toLowerCase()}:${input.token.trim()}`
    } else {
      value = await keychain.read()
      if (value == null) {
        forget()
        return { connected: false }
      }
    }
    const match = credential.exec(value)
    if (!match) return { error: connecting ? 'invalid' : 'keychain' }
    const [, account, token] = match
    signal.throwIfAborted()
    const timeout = AbortSignal.any([signal, AbortSignal.timeout(15_000)])
    const groups = Object.fromEntries(await Promise.all(Object.entries(lists(account)).map(async ([kind, list]) =>
      [kind, await collect(list, token, timeout)])))
    signal.throwIfAborted()
    if (connecting) {
      // An empty zone search alone cannot prove access to this account.
      if (!Object.entries(groups).some(([kind, group]) => group.items && (kind !== 'domains' || group.items.length))) {
        if (now() < retryAt) return { error: 'limited' }
        return { error: Object.values(groups).some(group => group.error === 'permission') ? 'permission' : 'unavailable' }
      }
      await keychain.save(value)
    } else if (cached?.account === account) {
      for (const [kind, group] of Object.entries(groups)) {
        // Only transient errors may retain previously permitted results.
        if (group.error === 'unavailable' || group.error === 'limited') {
          groups[kind] = { ...cached.snapshot.groups[kind], error: group.error }
        }
      }
    }
    const snapshot = { connected: true, suffix: account.slice(-4), groups }
    forget()
    cached = { account, at: now(), snapshot }
    expires = setTimeout(forget, 15 * 60_000).unref()
    return snapshot
  }

  return async (input, signal) => {
    const read = ['list', 'refresh'].includes(input.action)
    if (!read && !['connect', 'disconnect'].includes(input.action)) return { error: 'invalid' }
    if (pending) return read && pending.read ? pending.result : { error: 'busy' }
    const result = run(input, signal).catch(() => ({ error: signal.aborted ? 'unavailable' : 'keychain' }))
      .finally(() => { pending = undefined })
    pending = { read, result }
    return result
  }
}
