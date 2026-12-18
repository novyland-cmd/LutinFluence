import http from 'node:http'
import { readFileSync } from 'node:fs'
import { randomInt, randomBytes } from 'node:crypto'
import { networkInterfaces } from 'node:os'
import { files, validate, fingerprint } from './js/data-loader.js'
import { Room } from './js/game-engine.js'
const read = f => readFileSync(new URL(f, import.meta.url))
let data, signature, problem
try {
  const raw = files.map(f => JSON.parse(read('data/' + f + '.json')))
  data = validate(raw)
  signature = fingerprint(raw)
} catch (e) { problem = e.message; console.error(problem) }
const rooms = new Map()
setInterval(() => { for (const [id, r] of rooms) if (r.players.every(p => Date.now() - p.seen > 4 * 3600000)) rooms.delete(id) }, 60000).unref()
function play({ op, code, token, name, action, version }) {
  if (problem) throw Error(problem)
  if (version !== signature) throw Error('Données différentes du serveur. Rechargez la page.')
  if (op === 'create') {
    do { code = String(randomInt(100000, 1000000)) } while (rooms.has(code))
    const room = new Room(data, code)
    token = randomBytes(32).toString('hex')
    const p = room.join(name, token)
    rooms.set(code, room)
    return { token, state: room.view(p) }
  }
  const room = rooms.get(code)
  if (!room) throw Error('Partie introuvable ou expirée')
  if (op === 'join') {
    token = randomBytes(32).toString('hex')
    const p = room.join(name, token)
    return { token, state: room.view(p) }
  }
  const p = room.players.find(q => q.token === token)
  if (!p) throw Error('Session inconnue')
  if (op === 'leave') {
    room.leave(p)
    if (!room.players.length) rooms.delete(code)
    return { left: true }
  }
  p.seen = Date.now()
  if (op === 'act') room.act(p, action)
  return { state: room.view(p) }
}
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg', svg: 'image/svg+xml' }
export const server = http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  const path = req.url.split('?')[0]
  if (path === '/api') {
    res.setHeader('Access-Control-Allow-Origin', process.env.ORIGIN || '*')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
    if (req.method === 'OPTIONS') return res.end()
    res.setHeader('Content-Type', 'application/json')
    try {
      if (req.method !== 'POST') throw Error('Requête invalide')
      let body = ''
      req.setEncoding('utf8')
      for await (const chunk of req) { body += chunk; if (body.length > 8192) throw Error('Requête trop longue') }
      res.end(JSON.stringify(play(JSON.parse(body))))
    } catch (e) { res.statusCode = 400; res.end(JSON.stringify({ error: e.message })) }
    return
  }
  try {
    const f = path === '/' ? 'index.html' : path.slice(1)
    if (!/^(index\.html|(?:css|images|js|data|vendor)\/[\w./-]+)$/.test(f) || f.includes('..')) throw Error()
    const mime = types[f.split('.').pop()]
    if (!mime) throw Error()
    res.setHeader('Content-Type', mime)
    res.end(read(f))
  } catch { res.statusCode = 404; res.end('Introuvable') }
})
if (process.env.NODE_ENV !== 'test') server.listen(Number(process.env.PORT || 8080), '0.0.0.0', () => {
  for (const i of Object.values(networkInterfaces()).flat()) if (i.family === 'IPv4' && !i.internal) console.log('http://' + i.address + ':' + server.address().port)
})
