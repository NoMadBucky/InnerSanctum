import { privateJSON, savePrivateJSON } from './preferences.mjs'
import { maxReviewBytes, readProgress } from './public/photo-progress.js'

const filename = 'photo-review-progress.json'
export const reviewRequestLimit = maxReviewBytes + 1024

function validate(progress, projects, previous) {
  const book = readProgress(JSON.stringify(progress), projects, previous)
  if ([...book.places.keys()].some(key => key.startsWith('example:'))) throw new Error('Practice progress')
  return book
}

// Synchronous compare and replace, shared by both listeners of one workspace.
export function reviewProgress(directory, input, projects) {
  const { action, revision, progress } = input
  const load = action === 'load' && Object.keys(input).length === 2
  const save = action === 'save' && Object.keys(input).length === 4 && Number.isSafeInteger(revision) && revision >= 0
  if (!load && !save) return { status: 400 }

  const stored = privateJSON(directory, filename, { revision: 0, progress: null }, reviewRequestLimit)
  if (!Number.isSafeInteger(stored?.revision) || stored.revision < 0 || Object.keys(stored).length !== 2) {
    return { status: 503 }
  }
  let previous
  try {
    if (stored.revision !== 0 || stored.progress !== null) previous = validate(stored.progress)
  } catch { return { status: 503 } }
  if (load) return { status: 200, result: { revision: stored.revision, progress: stored.progress } }
  if (revision !== stored.revision) return { status: 409 }
  if (revision === Number.MAX_SAFE_INTEGER) return { status: 503 }
  try { validate(progress, projects, previous) } catch { return { status: 400 } }
  const next = { revision: revision + 1, progress }
  savePrivateJSON(directory, filename, next)
  return { status: 200, result: { revision: next.revision } }
}
