import { dataTable, metrics } from './connection-data.js'

const count = value => Number.isSafeInteger(value) && value >= 0
const address = value => typeof value === 'string' && value.length > 0 && value.length <= 45 && /^[\da-f:.]+$/i.test(value)

function valid(summary) {
  return summary?.version === 1 && [summary.frames, summary.bytes, summary.durationMs, summary.resets,
    summary.retransmissions].every(count) && summary.frames <= 50_000 && summary.resets <= summary.frames
    && summary.retransmissions <= summary.frames && Array.isArray(summary.pairs) && summary.pairs.length <= 20
    && summary.pairs.every(pair => address(pair?.a) && address(pair.b) && count(pair.frames) && count(pair.bytes)
      && pair.frames <= summary.frames && pair.bytes <= summary.bytes)
}

export function packetDiagnosticsPanel({ element, report }) {
  const section = element('section')
  section.id = 'packet-diagnostics'
  const instructions = element('p', 'Convert a saved Wireshark capture to a JSON summary on the Mac:')
  const command = element('pre')
  command.append(element('code', 'node workspace/wireshark-summary.mjs /path/to/capture.pcapng > summary.json'))
  const label = element('label', 'Open packet summary ')
  const input = element('input')
  input.type = 'file'
  input.accept = '.json,application/json'
  label.append(input)
  const clear = element('button', 'Clear summary')
  clear.className = 'text-button'
  clear.disabled = true
  const status = element('p')
  status.role = 'status'
  const result = element('div')
  section.append(instructions, command, label, clear, status, result)
  const number = new Intl.NumberFormat()
  let selection = 0

  function reset() {
    selection++
    input.value = ''
    status.textContent = ''
    result.replaceChildren()
    clear.disabled = true
    report('Open a saved summary')
  }

  clear.onclick = reset
  input.onchange = async () => {
    const file = input.files[0]
    reset()
    if (!file) return
    const current = selection
    try {
      if (file.size > 65_536) throw new Error()
      const summary = JSON.parse(await file.text())
      if (current !== selection) return
      if (!valid(summary)) throw new Error()
      const facts = metrics(element, [['Packets', number.format(summary.frames)], ['Bytes', number.format(summary.bytes)],
        ['Duration', `${number.format(summary.durationMs / 1000)} s`], ['TCP resets', number.format(summary.resets)],
        ['TCP retransmission flags', number.format(summary.retransmissions)]])
      const rows = summary.pairs.map(pair => [
        `${pair.a} ↔ ${pair.b}`, number.format(pair.frames), number.format(pair.bytes),
      ])
      result.append(facts, element('h2', 'Busiest IP pairs by bytes'),
        rows.length ? dataTable(element, 'IP pairs by bytes', ['IP pair', 'Packets', 'Bytes'], rows)
          : element('p', 'No IP pairs were found.'))
      report(`${number.format(summary.frames)} packets · ${number.format(summary.bytes)} bytes`)
      status.textContent = 'Summary opened in this tab.'
      clear.disabled = false
    } catch {
      if (current === selection) status.textContent = 'Choose a valid JSON summary from the Wireshark summary command.'
    }
  }
  return section
}

