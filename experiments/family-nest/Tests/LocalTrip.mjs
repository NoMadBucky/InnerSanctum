// End-to-end transport for the Swift client. Every identity, file and SQLite
// row is disposable. Use an ephemeral port, never the operator's service.
import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { initialize, openDirectory, people } from '../identity/directory.mjs'
import { identityService } from '../identity/service.mjs'
import { openTrip } from '../identity/trip.mjs'

const client = 'ios-test.apps.googleusercontent.com'
const dir = mkdtempSync(join(tmpdir(), 'nest-native-'))
const roster = Object.fromEntries(people.map(name => [name, { email: `${name}@gmail.com` }]))
const rosterDigest = createHash('sha256').update(JSON.stringify(Object.keys(roster).sort().map(name =>
  [name, roster[name].email]))).digest('hex')
const file = join(dir, 'members.sqlite')
const write = (name, value) => writeFileSync(join(dir, name), JSON.stringify(value), { mode: 0o600 })
const trip = {
  family: 'Sample', destination: 'Island', zone: 'Pacific/Honolulu', start: '2031-03-01', end: '2031-03-03',
  airports: { AAA: { city: 'Island', zone: 'Pacific/Honolulu' }, BBB: { city: 'Home', zone: 'America/Chicago' } },
  flights: { confirmation: 'EXAMPLE', airline: 'Example Air', passengers: ['Sample Traveler'],
    journeys: [{ label: 'Return', legs: [{ flight: 'FN12', from: 'AAA', to: 'BBB',
      departs: '2031-03-03T21:30:00-10:00', arrives: '2031-03-04T09:00:00-06:00' }] }] },
}
const entry = { title: 'Bus', place: 'Pier', day: '2031-03-02', time: '12:30', kind: 'Plan', confirmation: '', notes: '' }
let directory, service, server
try {
  initialize(file, roster)
  directory = openDirectory(file)
  write('web-client.json', { web: { client_id: 'web-test.apps.googleusercontent.com', client_secret: 'sample',
    redirect_uris: ['https://familynest.lounge.fyi/blonien/callback'] } })
  write('trip.json', { rosterDigest, trip, initialPlans: [entry] })
  service = openTrip(dir, directory, client)
  const signIn = name => directory.signIn({ ...roster[name], sub: `${name}-test`, email_verified: true },
    Math.floor(Date.now() / 1000))
  const member = signIn('alex'), admin = signIn('barry')
  const calendar = () => ({ events: [
    { id: 'one', title: 'Test picnic', start: 1930237200, end: 1930240800, allDay: false },
  ], incomplete: false })
  server = identityService(directory, client, undefined, undefined, calendar, service).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const photo = execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=500x300',
    '-frames:v', '1', '-f', 'mjpeg', 'pipe:1'])
  writeFileSync(join(dir, 'photo.jpg'), Buffer.concat([photo, Buffer.alloc(512 * 1024)]), { mode: 0o600 })
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=360x240:duration=1',
    '-c:v', 'libx264', '-an', '-metadata', 'comment=sample-original-only', join(dir, 'clip.mov')])
  // A macOS test executable or `xcrun simctl spawn ...` for the iOS build.
  const swift = spawn(process.argv[2], process.argv.slice(3), { stdio: ['pipe', 'pipe', 'inherit'], timeout: 60_000 })
  const send = value => swift.stdin.write(JSON.stringify(value) + '\n')
  send({ dir, port: server.address().port, member, admin })
  // Keep logins on the private pipes. The client can also replace a trip
  // document and restart the planner while keeping the real HTTP listener.
  createInterface({ input: swift.stdout }).on('line', line => {
    if (line === 'renew') return send(signIn('alex'))
    const { planId, day, confirmation, pdf, unavailable, flight } = JSON.parse(line)
    const bytes = Buffer.from(pdf, 'base64')
    const passBook = { planId, day, confirmation, sha256: createHash('sha256').update(bytes).digest('hex') }
    service.close()
    writeFileSync(join(dir, 'passes.pdf'), unavailable ? bytes.subarray(0, 8) : bytes, { mode: 0o600 })
    trip.flights.journeys[0].legs[0].flight = flight
    write('trip.json', { rosterDigest, trip, passBook })
    Object.assign(service, openTrip(dir, directory, client))
    send(true)
  })
  const [code] = await once(swift, 'exit')
  if (code === 0) console.log('Native drafts, chat history, restart, lost replies, conflicts, deletion, photos, video, pass and flight changes, renewal and sign-out verified.')
  process.exitCode = code ?? 1
} finally {
  server?.close()
  service?.close()
  directory?.close()
  rmSync(dir, { recursive: true, force: true })
}
