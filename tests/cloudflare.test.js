import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import worker, { GameRoom, Directory } from '../server/worker.js'
import { files, fingerprint, validate } from '../js/data-loader.js'
import { configure, send, invitation } from '../js/multiplayer.js'

const raw = files.map(f => JSON.parse(readFileSync('data/' + f + '.json')))
const version = fingerprint(raw)
const origin = 'https://novyland.ca'

function harness() {
  const objects = new Map()
  const allowed = { limit: async () => ({ success: true }) }
  const env = {
    REQUESTS: allowed, CREATIONS: allowed, ORIGIN: origin,
    ROOMS: {
      idFromName: code => code,
      get(code) {
        if (!objects.has(code)) {
          const storage = {
            get() { return structuredClone(this.game) },
            put(key, value) { this.game = structuredClone(value) },
            deleteAll() { delete this.game },
            setAlarm(time) { this.time = time },
            deleteAlarm() { delete this.time }
          }
          objects.set(code, { storage, blockConcurrencyWhile: fn => fn() })
        }
        const ctx = objects.get(code)
        // Simuler une éviction entre chaque requête.
        return { fetch: (url, init) => new GameRoom(ctx, env).fetch(new Request(url, init)) }
      }
    }
  }
  async function api(input, from = origin, method = 'POST') {
    const res = await worker.fetch(new Request('https://test.invalid/api', {
      method, headers: { Origin: from, 'Content-Type': 'application/json' },
      body: method === 'POST' ? JSON.stringify({ version, ...input }) : undefined
    }), env)
    return { status: res.status, headers: res.headers, ...res.body && await res.json() }
  }
  return { api, env, objects }
}

test('Worker • votes et scores après restauration, jetons, fermeture et isolation', async () => {
  const { api, objects } = harness()
  const a = await api({ op: 'create', name: 'A' })
  const code = a.state.code
  const other = await api({ op: 'create', name: 'Autre' })
  const players = [a]
  for (const name of ['B','C']) players.push(await api({ op: 'join', code, name }))
  const poll = p => api({ op: 'poll', code, token: p.token })
  const act = (p, phase, round, value = true) => api({ op: 'act', code, token: p.token, action: { phase, round, value } })
  assert.equal((await poll(other)).error, 'Session inconnue')
  await act(a, 'LOBBY', 0)
  for (const p of players) await act(p, 'ROLE_REVEAL', 0)
  await act(a, 'VOTING', 1, 'A')
  assert.equal((await act(a, 'VOTING', 1, 'B')).state.me.vote, 'B')
  assert.equal((await act(a, 'VOTING', 1, 'B')).state.me.vote, 'B')
  assert.equal((await poll(a)).state.me.vote, 'B')
  const b = (await poll(players[1])).state
  assert.equal(b.count, 1)
  assert.equal(b.result, null)
  assert.ok(!JSON.stringify(b).includes(a.token))
  for (const p of players.slice(1)) await act(p, 'VOTING', 1, 'A')
  assert.equal((await act(a, 'VOTING', 1, 'A')).status, 400)
  for (const p of players) {
    const { state } = await poll(p)
    assert.equal(state.result.votes[0].count, 2)
    assert.equal(state.result.votes[1].count, 1)
    assert.equal(state.me.score, raw[0].points.initial + state.result.decision.consequences[state.me.role.objectif.id])
  }
  for (const p of players) assert.ok((await api({ op: 'leave', code, token: p.token })).left)
  assert.equal((await poll(a)).status, 404)
  assert.equal(objects.get(code).storage.time, undefined)
  assert.equal((await api({ op: 'poll', code: other.state.code, token: other.token })).status, 200)
})

test('Worker • expiration, prolongation et alarme', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000000 })
  const { api, objects } = harness()
  const { state: { code }, token } = await api({ op: 'create', name: 'A' })
  const ctx = objects.get(code)
  const initial = ctx.storage.time
  assert.equal(initial, Date.now() + 14400000)
  t.mock.timers.tick(65000)
  await api({ op: 'poll', code, token })
  t.mock.timers.setTime(initial)
  await new GameRoom(ctx).alarm()
  assert.equal(ctx.storage.time, initial + 65000)
  t.mock.timers.tick(65000)
  await new GameRoom(ctx).alarm()
  assert.equal(ctx.storage.game, undefined)
  assert.equal((await api({ op: 'join', code, name: 'B' })).status, 404)
})

test('Worker • CORS, taille, compatibilité et limites avant accès aux salles', async () => {
  const { api, env, objects } = harness()
  const preflight = await api({}, origin, 'OPTIONS')
  assert.equal(preflight.status, 204)
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), origin)
  assert.equal((await api({}, origin + '.example')).status, 403)
  assert.equal((await api({ op: 'create', version: 'ancienne' })).status, 400)
  assert.equal((await api({ op: 'join', code: '123' })).status, 400)
  assert.equal((await api({ name: 'x'.repeat(8193) })).status, 413)
  env.CREATIONS = { limit: async () => ({ success: false }) }
  assert.equal((await api({ op: 'create', name: 'A' })).status, 429)
  env.REQUESTS = env.CREATIONS
  assert.equal((await api({ op: 'poll', code: '123456' })).status, 429)
  assert.equal(objects.size, 0)
})

test('Client • adresse API, empreinte, invitation et QR en production et sur Wi-Fi', async t => {
  const copy = structuredClone(raw)
  copy[0].serveur = 'https://test.workers.dev/'
  assert.equal(fingerprint(copy), version)
  const context = {}
  runInNewContext(readFileSync('vendor/qrcode.js', 'utf8'), context)
  t.after(() => { delete globalThis.location })
  for (const base of [origin + '/LutinFluence/', 'http://192.168.1.2:8080/']) {
    globalThis.location = new URL(base + '?ancien=1#secret')
    const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({}))
    configure(validate(copy))
    await send({ op: 'create' })
    assert.equal(fetch.mock.calls[0].arguments[0], base.startsWith('https') ? 'https://test.workers.dev/api' : '/api')
    fetch.mock.restore()
    const link = invitation('123456')
    assert.equal(link, base + '?p=123456')
    const qr = context.qrcode(0, 'M')
    qr.addData(link)
    qr.make()
    assert.match(qr.createDataURL(6,24), /^data:image\/gif;base64,/)
  }
  copy[0].points.initial++
  assert.notEqual(fingerprint(copy), version)
})

test('Suivi sans mot de passe • accès, confidentialité, expiration et fermeture', async () => {
  const { api, env } = harness()
  const rows = new Map()
  const storage = {
    list: () => rows, put: (key, value) => rows.set(key, value),
    delete: key => rows.delete(key), getAlarm: () => null, setAlarm() {}
  }
  const registry = new Directory({ storage })
  env.DIRECTORY = { idFromName: x => x, get: () => ({
    fetch: (url, init) => registry.fetch(new Request(url, init))
  }) }
  const overview = () => api({ op: 'overview' })
  assert.deepEqual((await overview()).games, [])
  const a = await api({ op: 'create', name: 'Secret' })
  const code = a.state.code
  assert.deepEqual((await overview()).games, [{ waiting: true, players: 1, minutes: 0 }])
  await api({ op: 'join', code, name: 'B' })
  await api({ op: 'join', code, name: 'C' })
  await api({ op: 'act', code, token: a.token, action: { phase: 'LOBBY', round: 0, value: true } })
  assert.deepEqual((await overview()).games, [{ waiting: false, players: 3, minutes: 0 }])
  rows.set('ancien', { seen: 0 })
  assert.equal((await overview()).games.length, 1)
  await registry.alarm()
  assert.equal(rows.size, 1)
  await api({ op: 'leave', code, token: a.token })
  assert.deepEqual((await overview()).games, [])
})
