export function summary(room) {
  if (!room.players.length || room.table || room.phase === 'CANCELLED') return null
  return {
    waiting: room.phase === 'LOBBY',
    players: room.players.length,
    seen: Math.max(...room.players.map(p => p.seen))
  }
}

export function active(entries) {
  return Array.from(entries).filter(([, row]) => row && row.seen > Date.now() - 4 * 3600000)
    .sort((a, b) => b[1].seen - a[1].seen)
}

export function overview(entries) {
  return active(entries).map(([, row]) => ({
    waiting: row.waiting, players: row.players,
    minutes: Math.max(0, Math.floor((Date.now() - row.seen) / 60000))
  }))
}
