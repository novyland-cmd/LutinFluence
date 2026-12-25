import { ranking } from './scoring.js'
import { randomInt, randomUUID } from 'node:crypto'
function shuffle(list) {
  const a = list.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
      ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
function requireValid(ok, message = 'Action non permise ou déjà confirmée') {
  if (!ok) throw Error(message)
}
export class Room {
  constructor(data, code) {
    Object.assign(this, data, { code, players: [], phase: 'LOBBY', round: 0, history: [], revision: 0 })
  }
  join(name, token) {
    requireValid(this.phase === 'LOBBY', 'Partie commencée')
    requireValid(this.players.length < this.c.joueurs.maximum, 'Salle complète')
    name = typeof name === 'string' ? name.trim() : ''
    requireValid(name && name.length <= 24 && !this.players.some(p => p.name.toLowerCase() === name.toLowerCase()), 'Nom absent, trop long ou déjà utilisé')
    const p = { name, token, id: randomUUID(), seen: Date.now() }
    this.players.push(p)
    this.host ??= p.id
    this.revision++
    return p
  }
  change(phase) {
    this.phase = phase
    for (const p of this.players) delete p.answer
  }
  finish(success) {
    this.table = ranking(this.players, success, this.c.points)
    this.change(success ? 'GAME_OVER_SUCCESS' : 'GAME_OVER_FAILURE')
  }
  impact(value) {
    this.gauge = Math.max(0, Math.min(this.c.sauvegardeNoel.maximum, this.gauge + value))
  }
  next() {
    if (this.round === this.deck.length) {
      if (this.gauge < this.c.sauvegardeNoel.seuilVictoire) this.finish(false)
      else this.change('FINAL_DEDUCTION')
      return
    }
    this.event = this.deck[this.round++]
    this.result = null
    this.impact(this.event.impactInitial)
    if (!this.gauge) this.finish(false)
    else this.change('VOTING')
  }
  act(p, { phase, round, value }) {
    requireValid(this.players.includes(p) && phase === this.phase && round === this.round && !this.table && this.phase !== "CANCELLED" && (phase === "ROUND_RESULT" || phase === "VOTING" || p.answer === undefined))
    const { players, c } = this
    if (phase === 'ROUND_RESULT') {
      requireValid(p.id === this.host && value === true, 'Seul l’hôte peut poursuivre la partie.')
      this.next()
    } else if (phase === 'LOBBY') {
      requireValid(p.id === this.host && players.length >= c.joueurs.minimum && players.every(q => Date.now() - q.seen < 15000), 'Attendez les joueurs connectés')
      const bag = shuffle(this.roles)
      for (const q of players) { q.role = bag.pop(); q.score = c.points.initial }
      this.gauge = c.sauvegardeNoel.initiale
      this.deck = shuffle(Object.entries(c.selectionEvenements).flatMap(([k, n]) => shuffle(this.events.filter(e => e.categorie === k)).slice(0, n)))
      this.change('ROLE_REVEAL')
    } else {
      if (phase === 'VOTING') requireValid(this.event.decisions.some(d => d.id === value))
      else if (phase === 'FINAL_DEDUCTION') requireValid(value && players.every(q => q === p || this.roles.some(r => r.objectif.id === value[q.id])))
      else requireValid(value === true)
      p.answer = value
      this.advanceIfReady()
    }
    this.revision++
  }
  advanceIfReady() {
    if (!this.players.every(q => q.answer !== undefined)) return
    if (this.phase === 'VOTING') this.resolve()
    else if (this.phase === 'FINAL_DEDUCTION') this.finish(true)
    else this.next()
  }
  leave(p) {
    requireValid(this.players.includes(p))
    this.players = this.players.filter(q => q !== p)
    if (this.host === p.id) this.host = this.players[0]?.id
    this.revision++
    if (this.phase === 'LOBBY' || this.table || this.phase === 'CANCELLED') return
    if (this.players.length < this.c.joueurs.minimum) this.change('CANCELLED')
    else this.advanceIfReady()
  }
  resolve() {
    const votes = this.event.decisions.map(d => ({ id: d.id, count: this.players.filter(p => p.answer === d.id).length }))
    const maxVotes = Math.max(...votes.map(v => v.count))
    const leaders = votes.filter(v => v.count === maxVotes)
    const winner = leaders.length === 1 ? leaders[0] : null
    const decision = winner ? this.event.decisions.find(d => d.id === winner.id) : null
    const impact = decision ? decision.sauvegardeNoel : this.c.impactSansMajorite
    this.impact(impact)
    if (decision) for (const p of this.players) p.score += decision.consequences[p.role.objectif.id]
    this.result = { votes, decision, impact }
    this.history.push({ event: this.event.id, ...this.result })
    if (!this.gauge) this.finish(false)
    else this.change('ROUND_RESULT')
  }
  view(p) {
    return {
      code: this.code, revision: this.revision, host: this.host, phase: this.phase, round: this.round, gauge: this.gauge, event: this.event, result: this.result, table: this.table,
      players: this.players.map(q => ({ name: q.name, id: q.id, online: Date.now() - q.seen < 15000 })),
      count: this.players.filter(q => q.answer !== undefined).length,
      me: { id: p.id, role: p.role, score: p.score, done: p.answer !== undefined, vote: this.phase === "VOTING" ? p.answer : undefined }
    }
  }
}
