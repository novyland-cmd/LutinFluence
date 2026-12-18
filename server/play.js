import { randomBytes } from 'node:crypto'

export function play(room, { op, name, token, action }) {
  if (op === 'create' || op === 'join') {
    token = randomBytes(32).toString('hex')
    const p = room.join(name, token)
    return { token, state: room.view(p) }
  }
  const p = room.players.find(q => q.token === token)
  if (!p) throw Error('Session inconnue')
  if (op === 'leave') {
    room.leave(p)
    return { left: true }
  }
  p.seen = Date.now()
  if (op === 'act') room.act(p, action)
  return { state: room.view(p) }
}
