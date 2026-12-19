let leaving = false
let navigating = false

// A socket can report session revocation before the HTTP response arrives.
// Both paths should leave the lounge, even when the old tab is still open.
export function sessionChanged() {
  if (navigating) return
  navigating = true
  for (const key of ['den', 'open-den-view', 'heard-invite', 'photo-return']) sessionStorage.removeItem(key)
  if (leaving) location.replace('/party/')
  else location.reload()
}

export async function signOut() {
  leaving = true
  try {
    const response = await fetch('/api/sign-out', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(8000),
      keepalive: true,
    })
    if (!response.ok && response.status !== 401) throw new Error('Sign out failed.')
    sessionChanged()
  } catch (error) {
    leaving = false
    throw error
  }
}
