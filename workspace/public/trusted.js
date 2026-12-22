// IndexedDB stores a non-exportable Web Crypto key for this origin, including
// its port. Neither the passkey nor the workspace grant goes into storage.
function storage(mode, operation) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('inner-sanctum', 1)
    open.onupgradeneeded = () => {
      if (mode === 'readonly') {
        open.transaction.abort() // Leave an unremembered profile untouched.
        resolve()
      } else open.result.createObjectStore('browser')
    }
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      try {
        const tx = db.transaction('browser', mode)
        const request = operation(tx.objectStore('browser'))
        tx.oncomplete = () => resolve(request.result)
        tx.onabort = () => reject(tx.error)
      } catch (error) { reject(error) } finally { db.close() }
    }
  })
}

const encode = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)))

export async function prepareBrowser() {
  const id = crypto.randomUUID()
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify'])
  const publicKey = encode(await crypto.subtle.exportKey('spki', pair.publicKey))
  await storage('readwrite', store => store.put({ id, key: pair.privateKey }, 'current'))
  return { id, publicKey }
}

export function forgetBrowser() {
  return storage('readwrite', store => store.delete('current'))
}

export async function resumeBrowser(post) {
  const saved = await storage('readonly', store => store.get('current'))
  if (!saved) return
  const { challenge } = await post('begin', { action: 'resume', id: saved.id })
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' },
    saved.key, new TextEncoder().encode(challenge))
  return post('finish', { action: 'resume', challenge, signature: encode(signature) })
}
