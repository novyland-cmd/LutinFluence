import { load } from './data-loader.js'
import { configure, send, share, invitation } from './multiplayer.js'
import { render, rules, secret, btn } from './ui.js?v=vote3'
const $ = id => document.getElementById(id), screen = $('screen'), popup = $('popup')
const notice = t => $('notice').textContent = t
const bind = (id, fn) => { if ($(id)) $(id).onclick = fn }
document.addEventListener("load", e => { if (e.target.matches?.(".art img")) e.target.classList.add("loaded") }, true)
const key = 'lutinfluence:' + location.pathname
let data, c, state, session, timer, busy = false, requested = new URL(location.href).searchParams.get('p')
bind('closePopup', () => popup.close())
popup.addEventListener('close', () => {
  if (!popup.open) popup.querySelector('article').replaceChildren()
})
function show(html) {
  popup.querySelector('article').innerHTML = html
  popup.querySelector('h2').id = 'popupTitle'
  popup.showModal()
  popup.querySelector('article').scrollTop = 0
}
function home() {
  screen.innerHTML = `<div class="hero"><span>🌲</span>🏠<span>🌲</span></div><h1>${c.nom}</h1><em>${c.slogan}</em>
 <p>${c.joueurs.minimum} à ${c.joueurs.maximum} joueurs　·　20–30 min　·　10 ans et +</p>
 ${btn('create', 'Créer une partie')}${btn('join', 'Rejoindre une partie')}</div>`
  bind('create', () => form(false))
  bind('join', () => form(true))
}
function form(join) {
  notice('')
  screen.innerHTML = `<article><h2>${join ? 'Rejoindre' : 'Créer'} une partie</h2><form id="enter">
 <label>Votre nom<input name="name" required maxlength="24" autocomplete="nickname"></label>
 ${join ? '<label>Code de partie<input name="code" inputmode="numeric" pattern="[0-9]{6}" required maxlength="6"></label>' : ''}
 <button>${join ? 'Rejoindre le conseil' : 'Créer la salle'}</button></form></article>${btn('back', 'Retour')}`
  if (join && requested) $('enter').elements.code.value = requested
  bind('back', home)
  $('enter').onsubmit = e => {
    e.preventDefault()
    request(join ? 'join' : 'create', Object.fromEntries(new FormData(e.target)))
  }
}
let pendingVote
function draw(s, force = false) {
  const changed = !state || state.phase !== s.phase || state.round !== s.round || (s.phase !== 'VOTING' && state.me.done !== s.me.done)
  if (!force && !changed && s.phase !== 'LOBBY' && s.revision === state.revision) return
  if (!changed && s.phase === 'LOBBY' && JSON.stringify(state.players) === JSON.stringify(s.players)) return
  const saved = changed ? [] : [...screen.querySelectorAll('select')].map(el => [el.name, el.value])
  state = s
  const pending = s.phase === 'VOTING' && pendingVote?.round === s.round
  screen.innerHTML = render(pending ? { ...s, me: { ...s.me, vote: pendingVote.value } } : s, data)
  if (changed) { popup.close(); window.scrollTo(0, 0) }
  for (const [name, value] of saved) {
    const field = screen.querySelector('form')?.elements.namedItem(name)
    if (field) field.value = value
  }
  if (!s.table && s.phase !== 'CANCELLED') {
    screen.insertAdjacentHTML('beforeend', btn('leave', 'Quitter la partie'))
    bind('leave', () => {
      const warning = s.phase === 'LOBBY' ? 'Votre place sera libérée.' :
        s.players.length <= c.joueurs.minimum ? 'Votre départ mettra fin à la partie pour tout le monde.' :
        'Les autres continueront sans vous. Vous ne pourrez plus revenir.'
      if (confirm('Quitter la partie ?\n' + warning)) request('leave')
    })
  }
  if ($('qr')) try {
    const qr = qrcode(0, 'M')
    qr.addData(invitation(s.code)); qr.make()
    $('qr').innerHTML = '<img alt="Invitation au conseil" src="' + qr.createDataURL(6, 24) + '">'
  } catch { $('qr').textContent = 'QR indisponible. Utilisez le lien.' }
  bind('share', async () => {
    try { await share(invitation(s.code), s.code); if (!navigator.share) notice('Lien copié !') }
    catch (e) { if (e.name !== 'AbortError') { screen.querySelector('input').select(); notice('Copiez le lien sélectionné.') } }
  })
  const act = value => request('act', { action: { phase: s.phase, round: s.round, value } })
  for (const id of ['start', 'ok']) bind(id, () => act(true))
  bind('secret', () => show(secret(s.me)))
  bind('home', reset)
  if ($('vote')) $('vote').onclick = e => {
    // A label also dispatches a click on its radio, even for the same choice.
    if (e.target.name !== 'vote') return
    for (const radio of e.currentTarget.querySelectorAll('input')) {
      radio.closest('label').classList.toggle('selected', radio.checked)
    }
    pendingVote = { phase: s.phase, round: s.round, value: e.target.value }
    flushVote()
  }
  if ($('guess')) $('guess').onsubmit = e => {
    e.preventDefault()
    act(Object.fromEntries(new FormData(e.target)))
  }
}
// Coalesce rapid changes while a poll or an earlier vote is in flight.
function flushVote() {
  if (busy || !pendingVote) return
  const action = pendingVote
  pendingVote = undefined
  if (session && state.phase === action.phase && state.round === action.round)
    request('act', { action })
}
function reset() {
  localStorage.removeItem(key)
  location.replace(location.pathname)
}
async function request(op, extra = {}) {
  if (busy) { if (op === "act" || op === "leave") setTimeout(() => request(op, extra), 150); return }
  busy = true
  clearTimeout(timer)
  try {
    const { state: s, token } = await send({ op, ...session, ...extra })
    if (op === 'leave') {
      session = null
      return reset()
    }
    if (token) {
      session = { code: s.code, token }
      localStorage.setItem(key, JSON.stringify(session))
      history.replaceState(null, '', location.pathname + '?p=' + s.code)
    }
    if (op !== 'poll' || $('notice').dataset.network) notice('')
    delete $('notice').dataset.network
    draw(s)
    if (s.phase === 'VOTING' && s.me.done && s.me.vote == null)
      notice('Le serveur ne renvoie pas votre choix. Vérifiez la mise à jour du serveur de jeu.')
  } catch (e) {
    if (extra.action?.phase === 'VOTING' && !pendingVote) draw(state, true)
    notice(e.message)
    if (op === 'poll') {
      $('notice').dataset.network = '1'
      if (e.message === 'Session inconnue' || e.message === 'Partie introuvable ou expirée') {
        session = null
        return reset()
      }
      if (!state) { screen.innerHTML = 'Reconnexion…' + btn('reset', 'Oublier cette partie'); bind('reset', reset) }
    }
  } finally {
    busy = false
    if (session && !state?.table && state?.phase !== "CANCELLED") timer = setTimeout(() => request('poll'), 1100)
    flushVote()
  }
}
try {
  data = await load(); c = data.c; configure(data)
  $('brand').innerHTML = '<img width="30" alt="" src="images/interface/meeple-novy.png"> ' + c.editeur
  $('credits').innerHTML = btn('rules', 'Règles du jeu') + '<p>' + c.nom + ' · v' + c.version + '<br>© 2026 ' + c.editeur + ' – ' + c.auteur + '</p>'
  bind('rules', () => show(rules(c)))
  session = JSON.parse(localStorage.getItem(key) || 'null')
  if (session && (!requested || session.code === requested)) request('poll')
  else { session = null; if (requested) form(true); else home() }
} catch (e) { screen.textContent = 'Chargement impossible • ' + e.message }
