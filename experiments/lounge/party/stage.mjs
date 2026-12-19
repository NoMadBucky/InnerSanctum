import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs'

// Only generated browser assets go to Workers Static Assets. The authenticated
// shell and the two private illustrations are Worker modules, never files
// addressable via the public assets binding.
const dist = `${import.meta.dirname}/../dist`
const root = `${dist}/pilot`
rmSync(root, { recursive: true, force: true })
cpSync(`${dist}/party`, root, { recursive: true, filter: path => !path.endsWith('/client-metadata.json') })
cpSync(`${dist}/entrance`, `${root}/enter`, { recursive: true })
cpSync(`${dist}/assets`, `${root}/assets`, { recursive: true })
cpSync(`${dist}/sofa.svg`, `${root}/sofa.svg`)
const index = readFileSync(`${root}/index.html`, 'utf8')
writeFileSync(`${root}/index.html`, index.replace('<html ', '<html data-connected '))
