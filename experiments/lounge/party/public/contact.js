const form = document.querySelector('form')
const button = form.querySelector('button')
const status = document.querySelector('[role=status]')
const message = form.elements.message
message.oninput = () => message.setCustomValidity('')
form.onsubmit = async event => {
  event.preventDefault()
  if (button.disabled) return
  if (!message.value.trim()) {
    message.setCustomValidity('Write a message first.')
    return message.reportValidity()
  }
  const body = JSON.stringify(Object.fromEntries(new FormData(form)))
  button.disabled = true
  status.textContent = 'Sending…'
  try {
    const res = await fetch(form.action, {
      method: 'POST', credentials: 'omit', redirect: 'error',
      headers: { 'Content-Type': 'application/json' }, body,
    })
    if (res.ok && (await res.json()).sent === true) {
      form.reset()
      form.hidden = true
      status.textContent = 'Thanks. Your message was sent to the lounge.fyi administrator.'
      status.focus()
      return
    }
    status.textContent = res.status === 429 ? 'Too many messages. Please try again later.' :
      res.status === 400 ? 'Please check the form and try again.' : 'Couldn’t send your message. Please try again later.'
  } catch {
    status.textContent = 'Couldn’t confirm delivery. Check your connection before trying again.'
  } finally {
    button.disabled = false
  }
}
button.disabled = false
