// The public example never reads a bundle or a private archive.
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { knowledgePage } from './knowledge-page.mjs'

const directory = mkdtempSync(join(tmpdir(), 'inner-sanctum-knowledge-'))
const file = join(directory, 'Knowledge.html')
writeFileSync(file, knowledgePage(), { mode: 0o600, flag: 'wx' })
console.log(file)
