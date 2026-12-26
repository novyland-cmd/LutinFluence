import { configure, send } from './multiplayer.js'
import { load } from './data-loader.js'

const [total, message, games, updated] = ['total','message','games','updated'].map(id => document.getElementById(id))
const count = (n, noun) => n + ' ' + noun + (n > 1 ? 's' : '')
let ready = false

function card(row) {
  const el = document.createElement('article')
  const title = document.createElement('strong')
  title.textContent = row.waiting ? 'En attente' : 'En jeu'
  const players = document.createElement('b')
  players.textContent = count(row.players, 'joueur')
  const activity = document.createElement('small')
  activity.textContent = 'Dernière activité il y a ' + (row.minutes ? row.minutes + ' min' : 'moins d’une minute')
  el.append(title, players, activity)
  return el
}

async function refresh() {
  try {
    if (!ready) {
      configure(await load())
      ready = true
    }
    const { games: rows } = await send({ op: 'overview' })
    const playing = rows.filter(row => !row.waiting)
    const waiting = rows.filter(row => row.waiting)
    const players = rows.reduce((sum, row) => sum + row.players, 0)
    total.textContent = rows.length ? count(playing.length, 'partie') + ' en cours · ' + count(waiting.length, 'salle') + ' en attente' : 'Aucune salle ouverte'
    message.textContent = rows.length ? count(players, 'joueur') + ' au total. Mieux vaut attendre avant de redéployer.' : 'Aucune activité signalée par le serveur.'
    games.replaceChildren(...playing.map(card), ...waiting.map(card))
    updated.textContent = 'Vérifié à ' + new Date().toLocaleTimeString('fr-CA')
  } catch (error) {
    total.textContent = 'Activité inconnue'
    message.textContent = error.message
    games.replaceChildren()
    updated.textContent = ''
  }
  setTimeout(refresh, 10000)
}
refresh()
