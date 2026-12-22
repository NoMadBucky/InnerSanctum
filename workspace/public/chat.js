import { bindSources } from './sources.js'

const $ = selector => document.querySelector(selector)

const errors = {
  key: 'Check the Unsloth API key or create a new inference-only key in Studio.',
  keychain: 'The Mac couldn’t access Keychain. Check that your login keychain is unlocked.',
  model: 'Load a local chat model in Unsloth Studio on the Mac, then check the connection again.',
  unavailable: 'Couldn’t reach Unsloth. Check that Studio is running on the Mac, then try again.',
  interrupted: 'The reply was interrupted. Try sending your message again.',
  length: 'This conversation is too long for the model. Start a new chat or shorten the message.',
  busy: 'The local model is busy. Try again when it finishes.',
  timeout: 'The model took too long to respond. Try a shorter message.',
  invalid: 'Check your message and try again.',
  sources: 'A source changed or expired. Remove it in Choose sources or open the file again to review its text.',
}

// Keep recent complete exchanges in the tab. Leave room for the grant and
// JSON envelope, including when the conversation contains multibyte text.
function recent(turns) {
  const encoder = new TextEncoder()
  let messages = turns.slice(-21)
  while (encoder.encode(JSON.stringify(messages)).length > 48_000) messages = messages.slice(2)
  return messages
}

async function readReply(response, append) {
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let pending = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) return { error: 'interrupted' }
    pending += value
    const lines = pending.split('\n')
    pending = lines.pop()
    for (const line of lines) {
      const event = JSON.parse(line)
      if (event.text) append(event.text)
      if (event.done || event.error || event.connected === false) return event
    }
  }
}

export function bindChat({ request, element, signal, projects, macFiles }) {
  const model = $('#chat-model')
  const connect = $('#connect-chat')
  const key = $('#studio-key')
  const check = $('#check-chat')
  const change = $('#change-key')
  const cancel = $('#cancel-key')
  const log = $('#messages')
  const compose = $('#compose')
  const prompt = $('#prompt')
  const reset = $('#new-chat')
  const send = $('#send-message')
  const stop = $('#stop-chat')
  const feedback = $('#chat-feedback')
  const context = $('#chat-context')
  let history = []
  let pending
  let configured = false
  const sources = bindSources({
    projects, element, signal, macFiles, hasMessages: () => !!log.childElementCount || !!prompt.value,
    change() {
      const sending = !!pending
      clearConversation()
      if (sending) controls(false)
      reset.hidden = false
    },
  })

  function controls(busy) {
    check.disabled = change.disabled = cancel.disabled = key.disabled = busy
    connect.querySelector('button').disabled = busy
    prompt.readOnly = busy
    send.hidden = !!pending
    stop.hidden = !pending
  }
  function setup(show) {
    key.value = ''
    connect.hidden = !show
    change.hidden = show || !configured
    cancel.hidden = !configured
    compose.hidden = show || !configured
  }
  function problem(code) {
    feedback.textContent = errors[code] ?? errors.unavailable
    if (code === 'key') {
      configured = false
      setup(true)
    }
  }
  async function status(connecting = false) {
    if (check.disabled) return
    model.textContent = 'Checking Unsloth…'
    feedback.textContent = ''
    controls(true)
    try {
      const req = connecting ? request('/chat/connect', { key: key.value.trim() }) : request('/chat/status')
      key.value = ''
      const state = await (await req).json()
      if (signal.aborted) return
      if (state.error) {
        model.textContent = 'Unsloth · Check connection'
        return problem(state.error)
      }
      configured = state.connected
      setup(!configured)
      if (!configured) model.textContent = 'Unsloth · Setup required'
      else if (!state.model) {
        model.textContent = 'Unsloth · No model loaded'
        problem('model')
      } else {
        const size = state.context ? ` · ${state.context.toLocaleString()} tokens` : ''
        model.textContent = `Unsloth · ${state.model}${size}`
      }
      compose.hidden = !state.model
    } catch {
      model.textContent = 'Unsloth · Check connection'
      if (!signal.aborted) problem('unavailable')
    } finally {
      controls(false)
    }
  }
  check.onclick = () => status()
  change.onclick = () => { setup(true); key.focus() }
  cancel.onclick = () => { setup(false); status() }
  connect.onsubmit = event => { event.preventDefault(); status(true) }

  function bubble(who, text) {
    const item = element('div')
    const message = element('p', text)
    item.append(element('strong', who), message)
    log.append(item)
    log.scrollTop = log.scrollHeight
    return message
  }

  function clearConversation() {
    pending?.abort()
    pending = undefined
    history = []
    log.replaceChildren()
    key.value = prompt.value = feedback.textContent = ''
    reset.hidden = true
  }
  function clear() {
    clearConversation()
    sources.reset()
  }
  signal.addEventListener('abort', clear, { once: true })
  reset.onclick = () => { clear(); controls(false); prompt.focus() }
  stop.onclick = () => pending?.abort()
  prompt.onkeydown = event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && matchMedia('(pointer: fine)').matches) {
      event.preventDefault()
      compose.requestSubmit()
    }
  }
  compose.onsubmit = async event => {
    event.preventDefault()
    const text = prompt.value.trim()
    if (!text || check.disabled || compose.hidden) return
    const messages = recent([...history, { role: 'user', content: text }])
    if (messages.length <= history.length) context.textContent = 'Only recent messages included'
    const controller = new AbortController()
    pending = controller
    const id = crypto.randomUUID()
    controller.signal.addEventListener('abort', () => {
      if (!signal.aborted) request('/chat/stop', { id }).catch(() => {})
    }, { once: true })
    controls(true)
    prompt.value = ''
    reset.hidden = false
    const question = bubble('You', text)
    const answer = bubble('Unsloth', '')
    let complete = false
    feedback.textContent = 'Waiting for the local model…'
    try {
      const response = await request('/chat', { id, messages, sources: sources.payload() }, controller.signal)
      const result = await readReply(response, delta => {
        if (controller.signal.aborted) return
        const follow = log.scrollHeight - log.clientHeight - log.scrollTop < 48
        feedback.textContent = ''
        answer.append(delta)
        if (follow) log.scrollTop = log.scrollHeight
      })
      if (controller.signal.aborted) return
      if (result.error || !result.done) {
        problem(result.connected === false ? 'key' : result.error)
      } else if (answer.textContent.trim()) {
        history = [...messages, { role: 'assistant', content: answer.textContent }]
        complete = true
        if (result.limited) feedback.textContent = 'Reply limit reached. Ask the model to continue.'
        return
      } else problem('interrupted')
    } catch {
      if (!controller.signal.aborted) problem('interrupted')
    } finally {
      if (pending === controller) {
        if (controller.signal.aborted) feedback.textContent = 'Reply stopped.'
        if (!complete) {
          prompt.value = text
          if (answer.textContent) answer.parentNode.querySelector('strong').textContent = 'Unsloth · Incomplete'
          else {
            answer.parentNode.remove()
            question.parentNode.remove()
          }
        }
        pending = undefined
        controls(false)
        if (!$('#chat').hidden && matchMedia('(pointer: fine)').matches) prompt.focus()
      }
    }
  }
  return {
    open() { if (!configured && connect.hidden) status() },
    leave() { key.value = '' },
    discuss: sources.open, closePicker: sources.close,
  }
}
