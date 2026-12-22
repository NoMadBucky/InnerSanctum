const $ = selector => document.querySelector(selector)
const errors = {
  permission: 'Check the account ID, token and read permissions.',
  keychain: 'Couldn’t access the Mac’s Keychain. Check that it’s unlocked.',
  invalid: 'Check the 32-character account ID and API token.',
  busy: 'Another Cloudflare request is running. Try again shortly.',
  limited: 'Cloudflare has rate-limited checks. Requests will resume after the cooldown.',
  unavailable: 'Couldn’t check Cloudflare. Try again shortly.',
}
const notes = {
  domains: 'Cloudflare zone status',
  workers: 'Last Worker update',
  hosts: 'Custom hostname → Worker',
  pages: 'Latest deployment stage',
  tunnels: 'Tunnel status reported by Cloudflare',
}
const time = stamp => new Date(stamp).toLocaleString()

// Surface trouble even when another category is selected. A failed refresh
// leaves the last check in its list, but cannot establish a current alert.
function alerts({ tunnels, pages }) {
  const messages = []
  for (const [group, state, label] of [[tunnels, 'down', 'down'], [tunnels, 'degraded', 'degraded'],
    [pages, 'failure', 'latest deployment failed']]) {
    if (group.error) continue
    const count = group.items.filter(item => item.state === state).length
    const resource = group === pages ? 'Pages project' : 'tunnel'
    if (count) messages.push(`${count} ${resource}${count === 1 ? '' : 's'}: ${label}`)
  }
  return messages.join(' · ')
}

export function bindCloudflare({ data, request, element, verifyTab, signal }) {
  const panel = $('#cloud-panel')
  const status = $('#cloud-status')
  const warning = $('#cloud-warning')
  const action = $('#cloud-action')
  const refresh = $('#cloud-refresh')
  const filters = [...panel.querySelectorAll('[data-cloud]')]
  const search = $('#cloud-filter')
  const rows = $('#cloud-rows')
  const dialog = $('#cloud-settings')
  const form = $('#cloud-form')
  const error = $('#cloud-error')
  const disconnect = $('#cloud-disconnect')
  const account = $('#cloud-account')
  const token = $('#cloud-token')
  let selected = 'domains'
  let snapshot, timer, reading
  let saving = false

  function draw() {
    const groups = snapshot.groups
    const issues = []
    for (const button of filters) {
      const kind = button.dataset.cloud
      const group = groups[kind]
      button.setAttribute('aria-pressed', String(kind === selected))
      button.querySelector('span').textContent = group.items ? `${group.items.length}${group.partial ? '+' : ''}` : '—'
      if (group.error || group.partial) issues.push(button.firstChild.textContent.trim())
    }
    const group = groups[selected]
    const checked = group.checked ? `${group.error ? 'Last successful check' : 'Checked'} ${time(group.checked)} · ` : ''
    $('#cloud-checked').textContent = checked + notes[selected]
    warning.textContent = group.error ? errors[group.error] : group.partial ? 'Only the first results are shown.'
      : issues.length ? `Incomplete or unavailable: ${issues.join(', ')}.` : ''
    const query = search.value.trim().toLowerCase()
    const scroll = rows.scrollTop
    rows.replaceChildren()
    if (!group.items) return
    for (const { name, detail, state, updated } of group.items) {
      const info = [detail, state, updated && time(updated)].filter(Boolean).join(' · ')
      if (!`${name} ${info}`.toLowerCase().includes(query)) continue
      const row = element('li')
      row.append(element('strong', name), element('small', info))
      if (['down', 'degraded', 'failure', 'pending', 'disabled', 'paused'].includes(state)) row.className = 'attention'
      rows.append(row)
    }
    if (!rows.childElementCount) rows.append(element('li', query ? 'No matches here.' : 'No resources returned for this account and token.'))
    rows.scrollTop = scroll
  }
  function reset() {
    const groups = Object.entries(snapshot?.groups ?? {})
    selected = groups.find(([, group]) => group.items?.length)?.[0]
      ?? groups.find(([, group]) => group.items)?.[0] ?? 'domains'
    search.value = ''
    rows.scrollTop = 0
    if (snapshot?.connected) draw()
  }
  for (const button of filters) button.onclick = () => {
    selected = button.dataset.cloud
    search.value = ''
    rows.scrollTop = 0
    draw()
  }
  search.oninput = () => { rows.scrollTop = 0; draw() }

  function display(result) {
    const changed = result.suffix !== snapshot?.suffix
    snapshot = result
    warning.textContent = ''
    status.textContent = result.connected ? `Account …${result.suffix} · Checks every 30s`
      : 'See your domains, Workers, Pages and tunnels here.'
    action.hidden = false
    action.textContent = result.connected ? 'Manage' : 'Connect Cloudflare'
    $('#cloud-data').hidden = refresh.hidden = !result.connected
    $('#cloud-alerts').textContent = result.connected ? alerts(result.groups) : ''
    if (!result.connected) {
      rows.replaceChildren()
      search.value = ''
      $('#cloud-checked').textContent = ''
      for (const button of filters) button.querySelector('span').textContent = ''
    } else if (changed) reset()
    else draw()
  }

  const visible = () => !signal.aborted && !panel.hidden && !document.hidden && data.verified && !dialog.open
  function schedule() {
    clearTimeout(timer)
    if (visible() && snapshot?.connected) timer = setTimeout(() => load(), 30_000)
  }
  function stop() {
    clearTimeout(timer)
    reading?.abort()
    reading = undefined
    refresh.disabled = false
  }
  async function load(manual = false) {
    if (!visible() || reading || saving) return
    clearTimeout(timer)
    reading = new AbortController()
    const active = reading.signal
    refresh.disabled = true
    if (!snapshot) {
      action.hidden = true
      status.textContent = 'Checking the connection on this Mac…'
    }
    try {
      const response = await request('/cloudflare', { action: manual ? 'refresh' : 'list' }, active)
      const result = await response.json()
      if (active.aborted || signal.aborted) return
      if (result.error) throw new Error(result.error)
      display(result)
    } catch (cause) {
      if (active.aborted || signal.aborted) return
      status.textContent = snapshot?.connected ? 'Showing the previous check' : 'Connection unavailable'
      $('#cloud-alerts').textContent = ''
      warning.textContent = errors[cause.message] ?? errors.unavailable
      refresh.hidden = false
    } finally {
      if (!active.aborted) {
        reading = undefined
        refresh.disabled = false
        schedule()
      }
    }
  }
  refresh.onclick = () => load(true)
  action.onclick = async () => {
    if (!data.verified) {
      action.disabled = true
      try { await verifyTab() } catch { warning.textContent = 'Verification didn’t finish. Try your passkey again.' }
      finally { action.disabled = false }
      return
    }
    stop()
    disconnect.hidden = !snapshot?.connected
    $('#cloud-title').textContent = snapshot?.connected ? `Cloudflare · …${snapshot.suffix}` : 'Connect Cloudflare'
    error.textContent = ''
    dialog.showModal()
    dialog.scrollTop = 0
  }
  dialog.querySelector('button').onclick = () => dialog.close()
  dialog.oncancel = event => { if (saving) event.preventDefault() }
  dialog.onclose = () => {
    form.reset()
    schedule()
  }
  async function save(change) {
    if (saving || !data.verified) return
    saving = true
    for (const control of dialog.querySelectorAll('button, input')) control.disabled = true
    error.textContent = change.action === 'connect' ? 'Checking read access…' : 'Disconnecting…'
    token.value = ''
    try {
      const response = await request('/cloudflare', change)
      const result = await response.json()
      if (signal.aborted) return
      if (result.error) throw new Error(result.error)
      display(result)
      dialog.close()
    } catch (cause) {
      error.textContent = errors[cause.message] ?? errors.unavailable
    } finally {
      saving = false
      for (const control of dialog.querySelectorAll('button, input')) control.disabled = false
    }
  }
  form.onsubmit = event => {
    event.preventDefault()
    save({ action: 'connect', account: account.value, token: token.value })
  }
  disconnect.onclick = () => {
    if (confirm('Stop checks and remove this token from Mac Keychain? Revoke the token separately in Cloudflare.')) {
      save({ action: 'disconnect' })
    }
  }

  function show(home) {
    panel.hidden = !home
    if (!home) {
      stop()
      dialog.close()
    } else if (!data.verified) {
      status.textContent = 'Verify to unlock Cloudflare, Files and Assets in this tab.'
      action.textContent = 'Verify with passkey'
      action.hidden = false
    } else load()
  }
  document.addEventListener('visibilitychange', () => document.hidden ? stop() : load(), { signal })
  signal.addEventListener('abort', () => {
    stop()
    form.reset()
    dialog.close()
    snapshot = undefined
    rows.replaceChildren()
  }, { once: true })
  return { show, reset }
}
