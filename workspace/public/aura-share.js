import { displayCopy, mediaURL } from './photo-files.js'

// Hand off exactly the rendition shown in the approval dialog. A new JPEG
// keeps source filenames, embedded camera metadata and review notes out of
// the file. No account, frame address or upload API is involved.
export async function prepareAura({ element, button, blob, signal, current }) {
  const jpeg = await displayCopy({ blob, meta: {} }, signal, 2560)
  if (!jpeg?.size || jpeg.type !== 'image/jpeg') throw new Error()
  const image = element('img')
  image.src = mediaURL(jpeg, signal)
  image.alt = 'JPEG prepared for Aura'
  await image.decode()
  signal.throwIfAborted()
  const file = new File([jpeg], 'Aura-photo.jpg', { type: 'image/jpeg' })
  const row = element('div'), message = element('small')
  row.className = 'pr-actions'
  message.role = 'status'
  const note = element('p', `Check this ${image.naturalWidth} × ${image.naturalHeight} JPEG. The original filename and camera metadata were removed. ` +
    'Choose the frame in Aura, or email the attachment from a registered contributor to the frame’s private address.')
  let busy = false
  async function transfer(share) {
    if (busy || signal.aborted || document.hidden) return
    busy = true
    try {
      if (!await current() || signal.aborted || document.hidden) return
      if (share) {
        await navigator.share({ files: [file] })
        message.textContent = 'Handed to the share sheet. Check delivery in Aura.'
      } else {
        const link = element('a')
        link.href = image.src
        link.download = file.name
        link.click()
        message.textContent = 'Download requested. Upload the JPEG in Aura and remove the local copy when finished.'
      }
    } catch (error) {
      if (!signal.aborted) message.textContent = error.name === 'AbortError'
        ? 'Sharing canceled.' : 'Couldn’t share the photo. Try downloading the JPEG.'
    } finally { busy = false }
  }
  try {
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      row.append(button('Share JPEG…', () => transfer(true)))
    }
  } catch { /* File sharing can be disabled by browser policy. */ }
  const uploader = element('a', 'Open Aura uploader')
  uploader.href = 'https://app.auraframes.com/'
  uploader.target = '_blank'
  uploader.rel = 'noopener noreferrer'
  row.append(button('Download JPEG', () => transfer(false)), uploader)
  message.textContent = 'Nothing sent. A download stays on this device after you lock.'
  return [image, note, row, message]
}
