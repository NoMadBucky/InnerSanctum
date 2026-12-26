// A bounded, single request with no implicit redirect handling. Callers
// supply the fixed transport, device binding and cancellation deadline.
export async function readDeviceJSON(connect, options, path, limit) {
  const unavailable = () => new Error('Device response unavailable')
  const response = await new Promise((resolve, reject) => {
    connect({ ...options, path }, resolve).on('error', reject)
  })
  const type = response.headers['content-type'] ?? ''
  if (response.statusCode !== 200 || response.headers['content-range'] !== undefined
      || !/^application\/json(?:\s*;|$)/i.test(type)
      || response.headers['content-encoding'] || Number(response.headers['content-length']) > limit) {
    response.destroy()
    throw unavailable()
  }
  const chunks = []
  let bytes = 0
  for await (const chunk of response) {
    bytes += chunk.length
    if (bytes > limit) throw unavailable()
    chunks.push(chunk)
  }
  if (!response.complete) throw unavailable()
  const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)))
  return { data, headers: response.headers }
}
