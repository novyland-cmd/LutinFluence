import { active, summary, overview } from './overview.js'
import { randomInt } from 'node:crypto'
import config from '../data/config.json' with { type: 'json' }
import roles from '../data/personnages.json' with { type: 'json' }
import events from '../data/evenements.json' with { type: 'json' }
import { fingerprint, validate } from '../js/data-loader.js'
import { Room } from '../js/game-engine.js'
import { play } from './play.js'

const raw = [config, roles, events]
const data = validate(raw)
const version = fingerprint(raw)
const lifetime = 4 * 3600000
const error = (message, status = 400) => Response.json({ error: message }, { status })

async function route(req, env) {
  if (new URL(req.url).pathname !== '/api') return error('Introuvable', 404)
  if (req.method === 'OPTIONS') return new Response(null, { status: 204 })
  if (req.method !== 'POST') return error('Méthode invalide', 405)
  const key = req.headers.get('CF-Connecting-IP') || 'local'
  if (!(await env.REQUESTS.limit({ key })).success) return error('Trop de requêtes', 429)
  if (!req.body || req.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return error('JSON requis', 415)
  const reader = req.body.getReader()
  const buffer = new Uint8Array(8192)
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (size + value.length > buffer.length) return error('Requête trop longue', 413)
    buffer.set(value, size)
    size += value.length
  }
  let input
  try { input = JSON.parse(new TextDecoder().decode(buffer.subarray(0, size))) }
  catch { return error('JSON invalide') }
  if (input?.op === 'overview') {
    return Response.json({ games: await (await directory(env).fetch(req.url)).json() })
  }
  if (!['create', 'join', 'poll', 'act', 'leave'].includes(input?.op)) return error('Requête invalide')
  if (input.version !== version) return error('Données différentes du serveur. Rechargez la page.')
  const creating = input.op === 'create'
  if (creating) {
    if (!(await env.CREATIONS.limit({ key })).success) return error('Trop de créations de salles', 429)
  } else if (typeof input.code !== 'string' || !/^[1-9]\d{5}$/.test(input.code)) return error('Code invalide')
  for (let attempt = 0; attempt < 5; attempt++) {
    if (creating) input.code = String(randomInt(100000, 1000000))
    const stub = env.ROOMS.get(env.ROOMS.idFromName(input.code))
    const response = await stub.fetch(req.url, { method: 'POST', body: JSON.stringify(input) })
    if (!creating || response.status !== 409) return response
    await response.body.cancel()
  }
  return error('Réessayez la création', 503)
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin')
    if (origin && origin !== env.ORIGIN) return error('Origine refusée', 403)
    let response
    try { response = await route(req, env) }
    catch { response = error('Service temporairement indisponible', 503) }
    const headers = new Headers(response.headers)
    headers.set('Access-Control-Allow-Origin', env.ORIGIN)
    headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS')
    headers.set('Access-Control-Allow-Headers', 'Content-Type')
    headers.set('Access-Control-Max-Age', '86400')
    headers.set('Cache-Control', 'no-store')
    headers.set('Vary', 'Origin')
    return new Response(response.body, { status: response.status, headers })
  }
}

export class GameRoom {
  constructor(ctx, env) {
    this.env = env
    this.ctx = ctx
    this.storage = ctx.storage
    this.presence = new Map()
  }

  async clear() {
    await this.storage.deleteAlarm()
    await this.storage.deleteAll()
    this.presence.clear()
  }

  async current() {
    const saved = await this.storage.get('game')
    if (!saved || saved.expires > Date.now()) return saved
    await this.clear()
  }

  async alarm() {
    await this.ctx.blockConcurrencyWhile(async () => {
      const saved = await this.current()
      if (saved) await this.storage.setAlarm(saved.expires)
    })
  }

  async fetch(request) {
    const input = await request.json()
    return this.ctx.blockConcurrencyWhile(async () => {
      const saved = await this.current()
      if (input.op === 'create' && saved) return error('Code occupé', 409)
      if (!saved && input.op !== 'create') return error('Partie introuvable ou expirée', 404)
      if (saved && saved.version !== version) return error('Version de partie incompatible')
      const room = Object.assign(new Room(data, input.code), saved?.state)
      for (const p of room.players) p.seen = this.presence.get(p.id) ?? p.seen
      let result
      try { result = play(room, input) }
      catch (e) { return error(e.message) }

      this.presence = new Map(room.players.map(p => [p.id, p.seen]))
      const expires = Date.now() + lifetime
      const publish = !room.players.length || input.op !== 'poll' || expires - saved.expires >= 60000
      if (!room.players.length) await this.clear()
      // Les consultations seules ne provoquent qu’une sauvegarde par minute.
      else if (publish) {
        const { c, roles, events, ...state } = room
        if (!saved) await this.storage.setAlarm(expires)
        await this.storage.put('game', { state, expires, version })
      }
      if (publish && this.env?.DIRECTORY) {
        try {
          await directory(this.env).fetch(request.url, {
            method: 'POST', body: JSON.stringify({ code: input.code, row: summary(room) })
          })
        } catch { console.warn('Registre temporairement indisponible') }
      }
      return Response.json(result)
    })
  }
}

// Registre interne partagé. Aucune requête cliente ne peut y écrire directement.
export class Directory {
  constructor(ctx) { this.storage = ctx.storage }

  async fetch(request) {
    if (request.method === 'GET') return Response.json(overview(await this.storage.list()))
    const { code, row } = await request.json()
    if (row) {
      await this.storage.put(code, row)
      if (await this.storage.getAlarm() == null) await this.storage.setAlarm(Date.now() + 3600000)
    } else await this.storage.delete(code)
    return new Response(null, { status: 204 })
  }

  async alarm() {
    const rows = await this.storage.list()
    const live = new Map(active(rows))
    for (const code of rows.keys()) if (!live.has(code)) await this.storage.delete(code)
    if (live.size) await this.storage.setAlarm(Date.now() + 3600000)
  }
}

function directory(env) {
  return env.DIRECTORY.get(env.DIRECTORY.idFromName('games'))
}
