import { execFile } from 'node:child_process'

const endpoint = 'http://127.0.0.1:8989/v1'
const service = 'local.innersanctum.workspace.unsloth'
const keyFormat = /^sk-unsloth-[a-zA-Z0-9_-]{16,256}$/

// Give security(1) only a fixed service/account. Keep the secret off the
// command line, out of the environment, and out of child-process errors.
function security(args, input = '') {
  return new Promise((resolve, reject) => {
    const child = execFile('/usr/bin/security', args, { timeout: 15_000, maxBuffer: 4096 },
      (error, stdout) => {
        if (!error) resolve(stdout.trim())
        else if (!input && error.code === 44) resolve(null) // errSecItemNotFound
        else reject(new ChatError('keychain'))
      })
    child.stdin.on('error', () => reject(new ChatError('keychain')))
    child.stdin.end(input)
  })
}

const macKeychain = {
  read: () => security(['find-generic-password', '-s', service, '-a', 'studio', '-w']),
  async save(key) {
    // -i reads commands on stdin. Only one restricted, whitespace-free token
    // can vary; never interpolate arbitrary user input into this command.
    if (!keyFormat.test(key)) throw new ChatError('key')
    await security(['-i'], `add-generic-password -U -s ${service} -a studio -w ${key}\n`)
    if (await this.read() !== key) throw new ChatError('keychain')
  },
}

class ChatError extends Error {}

function transcript(messages) {
  if (!Array.isArray(messages) || !messages.length || messages.length > 21 || !(messages.length % 2)
      || Buffer.byteLength(JSON.stringify(messages)) > 48_000) throw new ChatError('length')
  return messages.map((turn, index) => {
    const role = index % 2 ? 'assistant' : 'user'
    if (turn?.role !== role || typeof turn.content !== 'string' || !turn.content.trim()
        || turn.content.length > (index % 2 ? 16_384 : 4096)) throw new ChatError('invalid')
    return { role, content: turn.content }
  })
}

// Parse the OpenAI-compatible event stream here. Only visible answer text
// crosses the workspace boundary; omit reasoning, tools and raw server errors.
async function streamAnswer(body, send) {
  let pending = ''
  let length = 0
  let reason
  for await (const chunk of body.pipeThrough(new TextDecoderStream())) {
    pending += chunk
    if (pending.length > 262_144) throw new ChatError('interrupted')
    const lines = pending.split('\n')
    pending = lines.pop()
    for (const line of lines) {
      if (!line.startsWith('data:')) continue
      const data = line.slice(5).trim()
      if (data === '[DONE]') {
        if (!length || (reason && !['stop', 'length'].includes(reason))) throw new ChatError('interrupted')
        return send({ done: true, limited: reason === 'length' })
      }
      const event = JSON.parse(data)
      const choice = event.choices?.[0]
      if (event.error || choice?.delta?.tool_calls?.length) throw new ChatError('interrupted')
      const text = choice?.delta?.content
      if (typeof text === 'string' && text) {
        length += text.length
        if (length > 16_384) throw new ChatError('length')
        send({ text })
      }
      if (choice?.finish_reason) reason = choice.finish_reason
    }
  }
  throw new ChatError('interrupted')
}

export function createChat({ keychain = macKeychain, transport = fetch } = {}) {
  let active
  return async function chat(route, input, response, session) {
    // A proxy can keep the upstream socket open after the browser cancels.
    // Match the unlock and turn so a delayed stop cannot cancel a later reply.
    if (route === '/chat/stop') {
      if (active?.session === session && active.id === input.id) active.controller.abort()
      return response.writeHead(204).end()
    }
    const disconnected = new AbortController()
    const close = () => disconnected.abort()
    response.once('close', close)
    const timeout = AbortSignal.timeout(route === '/chat' ? 180_000 : 30_000)
    const signal = AbortSignal.any([session, disconnected.signal, timeout])
    const send = event => {
      if (!session.aborted && !disconnected.signal.aborted && !response.destroyed) {
        response.write(JSON.stringify(event) + '\n')
      }
    }
    try {
      const messages = route === '/chat' && transcript(input.messages)
      if (messages) {
        if (active) throw new ChatError('busy')
        active = { controller: disconnected, session, id: input.id }
      }
      const connecting = route === '/chat/connect'
      const key = connecting ? input.key : await keychain.read()
      if (!connecting && !key) return send({ connected: false })
      if (typeof key !== 'string' || !keyFormat.test(key)) throw new ChatError('key')

      async function studio(path, payload) {
        const result = await transport(endpoint + path, {
          method: payload ? 'POST' : 'GET', redirect: 'error', signal,
          headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
          body: payload && JSON.stringify(payload),
        })
        if (!result.ok) {
          await result.body?.cancel()
          if ([401, 403].includes(result.status)) throw new ChatError('key')
          if ([409, 429].includes(result.status)) throw new ChatError('busy')
          if ([400, 413].includes(result.status)) throw new ChatError('length')
          throw new ChatError('unavailable')
        }
        return result
      }

      // /v1/models also lists downloaded weights and non-chat models. A key
      // limited to inference may list these but cannot use Studio's admin API.
      const listing = await studio('/models')
      const { data } = await listing.json()
      if (!Array.isArray(data)) throw new ChatError('unavailable')
      const loaded = data.filter(model => model?.loaded === true && model.owned_by === 'unsloth-studio'
        && !model.task && typeof model.id === 'string' && model.id && !model.id.includes('::'))
      signal.throwIfAborted()
      if (connecting) await keychain.save(key)
      if (!messages) {
        const first = loaded[0]
        const model = loaded.length > 1 ? 'Active local model' : first?.id.split('/').pop().slice(0, 128)
        const context = loaded.length === 1 && Number.isSafeInteger(first.context_length) ? first.context_length : null
        return send({ connected: true, model: model || null, context })
      }
      if (!loaded.length) throw new ChatError('model')
      // Omitting model uses Studio's active local model. A client-supplied
      // model could switch weights or select an external provider.
      const result = await studio('/chat/completions', {
        messages, stream: true, max_tokens: 1024, enable_tools: false, mcp_enabled: false,
        enable_thinking: false, context_overflow: 'error',
      })
      response.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8')
      await streamAnswer(result.body, send)
    } catch (error) {
      const code = error instanceof ChatError ? error.message : timeout.aborted ? 'timeout' : 'unavailable'
      send({ error: code })
    } finally {
      if (active?.controller === disconnected) active = undefined
      response.off('close', close)
      disconnected.abort()
      response.end()
    }
  }
}
