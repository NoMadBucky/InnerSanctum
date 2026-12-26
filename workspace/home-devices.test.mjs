import assert from 'node:assert/strict'
import { test } from 'node:test'
import { googleHomeSource } from './google-home.mjs'
import { nestCredential, nestScope, nestSource } from './nest.mjs'

const signal = new AbortController().signal
const project = 'aaaaaaaa-1111-4222-8333-bbbbbbbbbbbb'
const binding = { project, device: 'fixture-thermostat', control: true }
const resource = `enterprises/${project}/devices/${binding.device}`
const login = nestCredential({ project, client: '1234-example.apps.googleusercontent.com',
  secret: 'private-fixture-secret', refresh: 'private-fixture-refresh' })
const trait = 'sdm.devices.traits.'
const device = () => ({
  type: 'sdm.devices.types.THERMOSTAT', name: resource, parentRelations: [{ displayName: 'Private room' }],
  traits: {
    [trait + 'Connectivity']: { status: 'ONLINE' },
    [trait + 'Settings']: { temperatureScale: 'FAHRENHEIT' },
    [trait + 'Temperature']: { ambientTemperatureCelsius: 20 },
    [trait + 'Humidity']: { ambientHumidityPercent: 35 },
    [trait + 'ThermostatMode']: { mode: 'HEATCOOL', availableModes: ['HEAT', 'COOL', 'HEATCOOL', 'OFF'] },
    [trait + 'ThermostatEco']: { mode: 'OFF', availableModes: ['OFF', 'MANUAL_ECO'] },
    [trait + 'ThermostatTemperatureSetpoint']: { heatCelsius: 19, coolCelsius: 23 },
    [trait + 'Fan']: { timerMode: 'OFF' },
  },
})

test('Nest uses scoped OAuth and one thermostat; commands match current modes and available traits', async () => {
  const actual = device(), writes = []
  let tokenReads = 0
  const source = nestSource(null, { readConfig: () => binding, key: { read: async () => login }, get: async (url, options) => {
    assert.equal(options.redirect, 'error')
    if (url === 'https://oauth2.googleapis.com/token') {
      tokenReads++
      assert.equal(options.body.get('refresh_token'), 'private-fixture-refresh')
      assert.equal(options.body.get('grant_type'), 'refresh_token')
      return Response.json({ access_token: 'test-access-token', expires_in: 3599, scope: nestScope })
    }
    assert.equal(options.headers.Authorization, 'Bearer test-access-token')
    if (options.method === 'POST') {
      assert.equal(url, `https://smartdevicemanagement.googleapis.com/v1/${resource}:executeCommand`)
      writes.push(JSON.parse(options.body))
      return Response.json({})
    }
    assert.equal(url, `https://smartdevicemanagement.googleapis.com/v1/${resource}`)
    return Response.json(actual)
  } })
  const { result } = await source({ action: 'status' }, signal)
  assert.equal(result.state.temperature, 20)
  assert.equal(result.state.humidity, 35)
  assert.doesNotMatch(JSON.stringify(result), /private|fixture-thermostat|oauth|test-access-token/i)
  assert.deepEqual(writes, [])
  const { version } = result.state
  for (const command of [
    { action: 'mode', value: 'HEAT' },
    { action: 'eco', value: 'MANUAL_ECO' },
    { action: 'setpoints', heat: 20, cool: 24 },
    { action: 'fan', seconds: 900 },
    { action: 'fan', seconds: 0 },
  ]) assert.equal((await source({ version, ...command }, signal)).status, 200)
  assert.deepEqual(writes.splice(0), [
    { command: 'sdm.devices.commands.ThermostatMode.SetMode', params: { mode: 'HEAT' } },
    { command: 'sdm.devices.commands.ThermostatEco.SetMode', params: { mode: 'MANUAL_ECO' } },
    { command: 'sdm.devices.commands.ThermostatTemperatureSetpoint.SetRange', params: { heatCelsius: 20, coolCelsius: 24 } },
    { command: 'sdm.devices.commands.Fan.SetTimer', params: { timerMode: 'ON', duration: '900s' } },
    { command: 'sdm.devices.commands.Fan.SetTimer', params: { timerMode: 'OFF' } },
  ])
  assert.equal(tokenReads, 1)
  assert.equal((await source({ action: 'status', thermostat: 'unconfigured' }, signal)).status, 400)
  assert.equal((await source({ action: 'setpoints', version, heat: 24, cool: 20 }, signal)).result.error, 'unsupported')
  actual.traits[trait + 'ThermostatMode'].mode = 'COOL'
  assert.equal((await source({ action: 'setpoints', version, heat: 20, cool: 24 }, signal)).result.error, 'changed')
  actual.traits[trait + 'ThermostatEco'].mode = 'MANUAL_ECO'
  const eco = (await source({ action: 'status' }, signal)).result.state
  assert.equal((await source({ action: 'setpoints', version: eco.version, cool: 24 }, signal)).result.error, 'unsupported')
  actual.traits[trait + 'Connectivity'].status = 'OFFLINE'
  assert.equal((await source({ action: 'fan', version: eco.version, seconds: 900 }, signal)).result.error, 'offline')
  assert.deepEqual(writes, [])
})

test('Nest read-only bindings and unexpected device types cannot send commands', async () => {
  const readonly = nestSource(null, { readConfig: () => ({ ...binding, control: false }), get: assert.fail })
  const input = { action: 'mode', value: 'OFF', version: 'a'.repeat(64) }
  assert.equal((await readonly(input, signal)).result.error, 'readOnly')
  let calls = 0
  const wrongDevice = nestSource(null, { readConfig: () => binding, key: { read: async () => login }, get: async url => {
    ++calls
    return url.endsWith('/token') ? Response.json({ access_token: 'test-access-token', expires_in: 3599 })
      : Response.json({ ...device(), type: 'sdm.devices.types.DOORBELL' })
  } })
  assert.equal((await wrongDevice(input, signal)).status, 503)
  assert.equal(calls, 2)
})

test('Google Home targets the selected pin and rejects rediscovery, external addresses and raw Cast commands', async () => {
  const first = { id: 'first', label: 'First speaker', host: '192.168.0.40', instance: 'Google-Home-Test',
    receiver: '00000000-0000-0000-0000-000000000011', control: true }
  const second = { ...first, id: 'second', label: 'Second speaker', host: '192.168.0.41', instance: 'Google-Nest-Mini-Test',
    receiver: '00000000-0000-0000-0000-000000000012', control: false }
  let pins = [first, second]
  const commands = []
  const source = googleHomeSource(null, { readConfig: () => pins, run: async input => {
    commands.push(input)
    return { volume: 26, muted: false, adjustable: true, title: 'Private audio' }
  } })
  assert.deepEqual(source.devices(), [{ id: 'first', label: 'First speaker' }, { id: 'second', label: 'Second speaker' }])
  assert.equal(googleHomeSource(null, { readConfig: () => [{ ...first, host: '127.0.0.1' }], run: assert.fail }), undefined)
  assert.equal((await source({ id: 'second', action: 'volume', value: 50 }, signal)).result.error, 'readOnly')
  assert.equal((await source({ id: 'first', action: 'launch', value: 'whatever' }, signal)).status, 400)
  assert.equal((await source({ id: 'first', action: 'status', host: second.host }, signal)).status, 400)
  assert.equal((await source({ id: 'not-approved', action: 'status' }, signal)).status, 400)
  assert.deepEqual(commands, [])
  const status = await source({ id: 'second', action: 'status' }, signal)
  assert.equal(status.result.state.volume, 26)
  assert.doesNotMatch(JSON.stringify(status), /192\.168|layout|Private audio/)
  assert.equal((await source({ id: 'first', action: 'mute', value: true }, signal)).status, 200)
  assert.deepEqual(commands.map(({ host, action }) => [host, action]), [[second.host, 'status'], [first.host, 'mute']])
  pins = [{ ...first, host: '192.168.0.55' }]
  assert.deepEqual(source.devices(), [])
  assert.equal((await source({ id: 'first', action: 'mute', value: true }, signal)).result.error, 'binding')
  assert.equal(commands.length, 2)
})
