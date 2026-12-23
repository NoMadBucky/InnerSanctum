import ICAL from 'ical.js'
import { fileURLToPath } from 'node:url'

const canceled = component => component.getFirstPropertyValue('status') === 'CANCELLED'

export function upcoming(source, now = new Date()) {
  const calendar = new ICAL.Component(ICAL.parse(source))
  if (calendar.name !== 'vcalendar') throw new Error()
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setDate(end.getDate() + 90)
  const events = [], exceptions = new Map()
  let partial = false
  const components = calendar.getAllSubcomponents('vevent')
  for (const component of components) {
    if (!component.hasProperty('recurrence-id')) continue
    const uid = component.getFirstPropertyValue('uid')
    if (!exceptions.has(uid)) exceptions.set(uid, [])
    exceptions.get(uid).push(component)
  }
  function include(item, from, to) {
    if (canceled(item.component)) return
    const begin = from.toJSDate(), finish = to.toJSDate()
    if (begin >= end || (begin < start && finish <= start)) return
    if (!Number.isFinite(+begin) || !Number.isFinite(+finish)) throw new Error()
    const title = String(item.summary || 'Busy').replace(/https?:\/\/\S+|private-[a-f0-9]{32}/gi, '[link]').slice(0, 300)
    events.push({ title, start: from.isDate ? from.toString() : begin.toISOString(),
      end: to.isDate ? to.toString() : finish.toISOString() })
  }
  let remaining = 150_000
  for (const component of components) {
    if (canceled(component) || component.hasProperty('recurrence-id')) continue
    try {
      const related = exceptions.get(component.getFirstPropertyValue('uid')) ?? []
      const item = new ICAL.Event(component, { exceptions: related, strictExceptions: true })
      if (!item.isRecurring()) {
        include(item, item.startDate, item.endDate)
        continue
      }
      const iterator = item.iterator()
      for (let date; (date = iterator.next());) {
        if (--remaining < 0 || events.length > 5000) { partial = true; break }
        if (date.toJSDate() >= end) break
        // Cancellations may omit DTSTART and DTEND. Avoid calculating a
        // duration for those exceptions, or the rest of the series is lost.
        const override = item.exceptions[date.toString()]
          ?? item.exceptions[date.convertToZone(ICAL.Timezone.utcTimezone).toString()]
        if (override && canceled(override.component)) continue
        const occurrence = item.getOccurrenceDetails(date)
        if (!canceled(occurrence.item.component)) include(occurrence.item, occurrence.startDate, occurrence.endDate)
      }
    } catch { partial = true }
  }
  events.sort((a, b) => a.start.localeCompare(b.start))
  return { events: events.slice(0, 1000), partial: partial || events.length > 1000 }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const input = []
    for await (const block of process.stdin) input.push(block)
    process.stdout.write(JSON.stringify(upcoming(Buffer.concat(input).toString('utf8'))))
  } catch { process.exitCode = 1 }
}
