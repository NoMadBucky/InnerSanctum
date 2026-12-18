import { isDeepStrictEqual } from 'node:util'
import { l } from '@atproto/lex-schema'
import { confirmWriter, LabError, uuid } from './validation.mjs'

const reference = l.object({ uri: l.string({ format: 'at-uri' }), cid: l.string({ format: 'cid' }) })
const revision = l.record('any', 'com.example.family.eventRevision', l.object({
  eventId: l.string({ format: 'at-uri' }),
  parents: l.array(reference, { maxLength: 32 }),
  details: l.optional(l.object({
    title: l.string({ minLength: 1, maxLength: 160 }),
    startsAt: l.string({ format: 'datetime' }),
    endsAt: l.string({ format: 'datetime' }),
  })),
}))
export const calendarSchema = l.space('literal:calendar', 'com.example.family.calendar', [revision])

export function calendarStore(space, names, flush) {
  const uriFor = (did, key) => `${space}/${did}/${revision.$type}/${key}`

  async function records(viewer) {
    const result = new Map()
    for await (const item of viewer.reader(calendarSchema, space).allRecords()) {
      if (!item.valid || item.collection !== revision.$type) continue
      const uri = uriFor(item.repo, item.rkey)
      result.set(uri, {
        ref: { uri, cid: item.cid.toString() },
        author: names.get(item.repo) ?? 'Family member',
        record: item.record,
      })
    }
    return result
  }

  async function snapshot(viewer) {
    const events = new Map()
    for (const entry of (await records(viewer)).values()) {
      const id = entry.record.eventId
      if (!events.has(id)) events.set(id, [])
      events.get(id).push(entry)
    }

    let incompleteEvents = 0
    const sharedEvents = []
    for (const [id, entries] of events) {
      const byUri = new Map(entries.map(entry => [entry.ref.uri, entry.ref.cid]))
      const incomplete = !byUri.has(id) || entries.some(({ ref, record }) =>
        (ref.uri === id) !== (record.parents.length === 0) ||
        record.parents.some(parent => byUri.get(parent.uri) !== parent.cid))
      if (incomplete) {
        incompleteEvents++
        continue
      }
      const replaced = new Set(entries.flatMap(entry => entry.record.parents.map(parent => parent.uri)))
      const versions = entries.filter(entry => !replaced.has(entry.ref.uri))
        .map(({ ref, author, record }) => ({ ref, author, details: record.details }))
        .sort((a, b) => a.ref.uri.localeCompare(b.ref.uri))
      if (versions.length === 1 && !versions[0].details) continue
      sharedEvents.push({ id, versions })
    }
    return { events: sharedEvents, incompleteEvents }
  }

  async function save(author, change) {
    if (!uuid(change?.id)) {
      throw new LabError(400, 'Invalid edit ID.')
    }

    const uri = uriFor(author.did, change.id)
    const eventId = change.eventId ?? uri
    const parents = change.parents
    const input = change.details
    const details = input === undefined ? undefined : {
      title: typeof input?.title === 'string' ? input.title.trim() : input?.title,
      startsAt: input?.startsAt,
      endsAt: input?.endsAt,
    }
    const record = { $type: revision.$type, eventId, parents, ...(details && { details }) }
    if (!revision.matches(record) ||
        (change.eventId == null ? parents.length !== 0 || !details : parents.length === 0) ||
        new Set(parents.map(parent => parent.uri)).size !== parents.length ||
        (details && !(Date.parse(details.endsAt) > Date.parse(details.startsAt)))) {
      throw new LabError(400, 'Enter a title and valid start and end times.')
    }

    function matchesReplay(entry) {
      if (!entry) return false
      if (!isDeepStrictEqual(entry.record, record)) {
        throw new LabError(409, 'This edit ID already belongs to another change.')
      }
      return true
    }

    const visible = await records(author)
    if (matchesReplay(visible.get(uri))) return
    if (parents.some(parent => {
      const base = visible.get(parent.uri)
      return !base || base.ref.cid !== parent.cid || base.record.eventId !== eventId
    })) {
      throw new LabError(409, 'A previous version is unavailable. Refresh before editing.')
    }

    try {
      await author.personal('com.atproto.space.createRecord', {
        space, repo: author.did, collection: revision.$type, rkey: change.id, record,
      })
    } catch (error) {
      // Another attempt may have committed this same edit. Confirm against the
      // verified repository before acknowledging an uncertain write.
      await flush()
      if (!matchesReplay((await records(author)).get(uri))) throw error
    }
    await flush()
    await confirmWriter(author.reader(calendarSchema, space), author.did)
  }

  return { snapshot, save }
}
