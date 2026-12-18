import { readFileSync } from 'node:fs'
import { file, initialize, openDirectory } from './directory.mjs'

process.umask(0o077)
const [command, person] = process.argv.slice(2)
if (command === 'init') {
  // Input contains personal information. Do not echo it even on JSON errors.
  try {
    initialize(file, JSON.parse(readFileSync(0, 'utf8')))
    console.log('Created four private Family Nest reservations.')
  } catch {
    console.error('Could not initialize. Check input, uniqueness, permissions and existing directory.')
    process.exitCode = 1
  }
} else if (command === 'assign' || command === 'disable') {
  const directory = openDirectory(file)
  try {
    if (command === 'assign') directory.assign(person, readFileSync(0, 'utf8').trim())
    else directory.disable(person)
  } finally {
    directory.close()
  }
} else {
  throw new Error('Use init, assign PERSON or disable PERSON')
}
