import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Readable } from 'node:stream'
import { files, validate, fingerprint } from '../js/data-loader.js'
import { Room } from '../js/game-engine.js'
import { ranking } from '../js/scoring.js'
import { render } from '../js/ui.js'
process.env.NODE_ENV = 'test'
const { server } = await import('../serveur.js')
const raw = files.map(f => JSON.parse(readFileSync('data/' + f + '.json')))
const data = validate(raw)
function setup(n) {
  const r = new Room(data, '123456')
  for (let i = 0; i < n; i++)r.join('J' + i, 'secret' + i)
  step(r, r.players[0])
  return r
}
function step(r, p, value = true) { r.act(p, { phase: r.phase, round: r.round, value }) }
function all(r, v) { for (const p of r.players) step(r, p, v) }
test('Configuration et équilibre des conséquences', () => {
  for (const role of data.roles) {
    const vals = data.events.flatMap(e => e.decisions.map(d => d.consequences[role.objectif.id]))
    assert.equal(vals.length, 80)
    assert.equal(vals.reduce((n, x) => n + Math.max(0, x), 0), 48)
    assert.equal(vals.reduce((n, x) => n + Math.min(0, x), 0), -32)
  }
  for (const breakIt of [a => a[0].nombreManches++, a => a[1].pop(), a => a[2][0].decisions.pop(), a => a[2][1].id = a[2][0].id, a => a[2][1].decisions[0].consequences.repos = 4]) {
    const a = structuredClone(raw); breakIt(a); assert.throws(() => validate(a))
  }
})
for (let n = 3; n <= 8; n++)test(n + ' joueurs • six manches et déductions', () => {
  const r = setup(n), ps = r.players
  assert.equal(new Set(ps.map(p => p.role.id)).size, n)
  assert.equal(new Set(r.deck).size, 6)
  for (const [cat, count] of Object.entries(data.c.selectionEvenements)) assert.equal(r.deck.filter(e => e.categorie === cat).length, count)
  assert.throws(() => r.join('Retard', 'x'))
  all(r)
  for (let i = 1; i <= 6; i++) {
    assert.equal(r.round, i)
    assert.equal(r.phase, 'VOTING')
    const d = r.event.decisions.reduce((a, b) => a.sauvegardeNoel > b.sauvegardeNoel ? a : b)
    const old = ps.map(p => p.score), before = r.gauge
    const action = { phase: r.phase, round: i, value: d.id }
    step(r, ps[0], d.id)
    r.act(ps[0], action)
    const view = r.view(ps[1])
    assert.equal(view.count, 1)
    assert.equal(view.result, null)
    assert.deepEqual(Object.keys(view.players[0]), ['name', 'id', 'online'])
    assert.ok(!JSON.stringify(view).includes('secret0'))
    assert.doesNotMatch(render(view, data), /Confirmer mon vote| checked/)
    for (const p of ps.slice(1)) step(r, p, p === ps[1] ? r.event.decisions.find(x => x !== d).id : d.id)
    assert.throws(() => r.act(ps[0], action))
    assert.equal(r.history.length, i)
    assert.equal(r.gauge, Math.min(10, before + d.sauvegardeNoel))
    ps.forEach((p, k) => assert.equal(p.score, old[k] + d.consequences[p.role.objectif.id]))
    step(r,ps[0])
  }
  assert.equal(r.phase, 'FINAL_DEDUCTION')
  const answers = Object.fromEntries(ps.map(p => [p.id, p.role.objectif.id]))
  step(r, ps[0], answers)
  assert.equal(r.view(ps[1]).table, undefined)
  assert.ok(!JSON.stringify(r.view(ps[1])).includes(ps[0].role.nom))
  for (const p of ps.slice(1)) step(r, p, answers)
  assert.equal(r.phase, 'GAME_OVER_SUCCESS')
  r.table.forEach((p, i) => { assert.equal(p.deduction, 2 * (n - 1)); assert.equal(p.discretion, 0); if (i) assert.ok(r.table[i - 1].total >= p.total) })
})
test('Échecs immédiats et seuil final', () => {
  let r = setup(3); r.gauge = 1; r.deck[0] = data.events[0]; all(r)
  assert.equal(r.gauge, 0); assert.equal(r.phase, 'GAME_OVER_FAILURE')
  r = setup(3); r.gauge = 1; r.deck[0] = data.events[12]; all(r); all(r, 'D')
  assert.equal(r.phase, 'GAME_OVER_FAILURE')
  for (const end of [6, 7]) {
    r = setup(3); r.deck = Array(6).fill(data.events[12]); all(r)
    for (let i = 0; i < 6; i++) { all(r, i === 5 && end === 7 ? 'B' : 'C'); step(r,r.players[0]) }
    assert.equal(r.phase, end === 6 ? 'GAME_OVER_FAILURE' : 'FINAL_DEDUCTION')
  }
})
test('Discrétion et victoire partagée', () => {
  const r = setup(3)
  for (const p of r.players) p.answer = Object.fromEntries(r.players.map(q => [q.id, p.role.objectif.id]))
  const rows = ranking(r.players, true, r.c.points)
  assert.ok(rows.every(p => p.discretion === 2 && p.total === 2))
})
async function api(params) {
  const req = Object.assign(Readable.from([JSON.stringify({ version: fingerprint(raw), ...params })]), { method: 'POST', url: '/api' })
  return new Promise(resolve => server.emit('request', req, { setHeader() { }, end(msg) { resolve(JSON.parse(msg)) } }))
}
test('API • création, capacité, jeton et reprise de session', async () => {
  const { state, token } = await api({ op: 'create', name: 'Hôte' })
  const code = state.code
  for (let i = 1; i <= 7; i++)assert.equal((await api({ op: 'join', name: 'P' + i, code })).state.players.length, i + 1)
  assert.ok((await api({ op: 'join', name: 'P8', code })).error)
  assert.ok((await api({ op: 'poll', code, token: 'non' })).error)
  const started = await api({ op: 'act', code, token, action: { phase: 'LOBBY', round: 0, value: true } })
  const back = await api({ op: 'poll', code, token })
  assert.equal(back.state.phase, 'ROLE_REVEAL')
  assert.deepEqual(back.state.me, started.state.me)
})

import { runInNewContext } from 'node:vm'
test('Invitation • génération du QR sans service externe', () => {
  const context = {}
  runInNewContext(readFileSync('vendor/qrcode.js', 'utf8'), context)
  const qr = context.qrcode(0, 'M')
  qr.addData('http://192.168.1.100:8080/?p=123456')
  qr.make()
  assert.match(qr.createDataURL(6, 24), /^data:image\/gif;base64,/)
})

import { secret } from '../js/ui.js'
test('Fiche privée accessible pendant toutes les phases et les attentes', () => {
  const r = setup(3)
  const me = r.players[0]
  function check() {
    const html = render(r.view(me), data)
    assert.match(html, /id="secret".*Mon lutin et mon objectif/)
    const card = secret(r.view(me).me)
    assert.ok(card.includes(me.role.nom) && card.includes(me.role.objectif.description))
  }
  function confirm(value = true) {
    check()
    step(r, me, value)
    check()
    for (const p of r.players.slice(1)) step(r, p, value)
  }
  confirm()
  for (let i = 0; i < 6; i++) {
    confirm(r.event.decisions.reduce((a,b) => a.sauvegardeNoel > b.sauvegardeNoel ? a : b).id)
    check()
    step(r,me)
  }
  confirm(Object.fromEntries(r.players.map(p => [p.id, p.role.objectif.id])))
  check()
})
test('Fermer masque la fenêtre et efface le contenu privé', async () => {
  const article = { replaceChildren() { this.innerHTML = '' } }
  const popup = {
    querySelector: () => article,
    addEventListener(type, handler) { this[type + 'Handler'] = handler },
    showModal() { this.open = true },
    close() { this.open = false; this.closeHandler() }
  }
  const elements = { popup, closePopup: {}, screen: {}, credits: {}, brand: {}, rules: {} }
  const src = readFileSync('js/app.js','utf8').replace(/^import .*$/gm,'')
  await runInNewContext('(async()=>{' + src + '})()', {
    document: {getElementById: id => elements[id], addEventListener() {}},
    location: new URL('http://localhost/'), URL, localStorage: {getItem:()=>null},
    load: async()=>data, configure(){}, btn:()=>'', rules:()=>'<h2>Règles</h2>'
  })
  for(let i=0;i<2;i++){
    elements.rules.onclick()
    assert.equal(popup.open,true)
    elements.closePopup.onclick()
    assert.equal(popup.open,false)
    assert.equal(article.innerHTML,'')
  }
  assert.match(readFileSync('css/style.css','utf8'),/dialog:not\(\[open\]\)\{display:none\}/)
})
test('Un vote modifié reste privé et seul le dernier choix compte', () => {
  const r = setup(3)
  const [a,b,c] = r.players
  step(r,a)
  assert.throws(() => step(r,a))
  step(r,b)
  step(r,c)
  step(r,a,'A')
  step(r,b,'B')
  step(r,a,'B')
  assert.throws(() => step(r,a,'Z'))
  assert.equal(r.view(b).count,2)
  assert.equal(r.view(c).me.vote,undefined)
  const html = render(r.view(a),data)
  assert.match(html,/value="B" checked/)
  assert.equal(html.match(/type="radio"/g).length,4)
  step(r,c,'C')
  assert.equal(r.result.decision.id,'B')
  assert.deepEqual(r.result.votes.map(v => v.count),[0,2,1,0])
  assert.throws(() => r.act(a,{phase:'VOTING',round:1,value:'A'}))
})
test('Un choix seul en tête suffit pour appliquer les effets à tous', () => {
  for (const [votes, id] of [['ABBC','B'], ['AAABBCD','A'], ['ABCDDD','D']]) {
    const r = setup(votes.length)
    all(r)
    const decision = r.event.decisions.find(d => d.id === id)
    r.players.forEach((p,i) => step(r,p,votes[i]))
    assert.equal(r.result.decision,decision)
    assert.equal(r.result.impact,decision.sauvegardeNoel)
    for (const p of r.players) assert.equal(p.score,decision.consequences[p.role.objectif.id])
  }
})
test('En cas d’égalité en tête, Noël perd un point et les scores restent inchangés', () => {
  for (const votes of ['ABC', 'ABCD', 'AABB', 'AABBC', 'ABBCCDD']) {
    const r = setup(votes.length)
    all(r)
    const before = r.gauge
    r.players.forEach((p,i) => { p.score = i-1; step(r,p,votes[i]) })
    assert.equal(r.result.decision,null)
    assert.equal(r.gauge,before-1)
    assert.ok(r.players.every((p,i)=>p.score===i-1))
    assert.match(render(r.view(r.players[0]),data),/Égalité en tête/)
  }
})
test('La pénalité peut faire tomber Noël à zéro', () => {
  const r = setup(3)
  all(r)
  r.gauge = 1
  r.players.forEach((p,i)=>step(r,p,'ABC'[i]))
  assert.equal(r.phase,'GAME_OVER_FAILURE')
  assert.match(render(r.view(r.players[0]),data),/Égalité en tête/)
})
test('Départ de l’hôte dans la salle et invalidation du jeton', async () => {
  const {state,token} = await api({op:'create',name:'Yvon'})
  const code = state.code
  const other = await api({op:'join',code,name:'Luc'})
  assert.ok((await api({op:'leave',code,token})).left)
  assert.ok((await api({op:'poll',code,token})).error)
  const back = await api({op:'poll',code,token:other.token})
  assert.equal(back.state.host,other.state.me.id)
  assert.equal(back.state.players.length,1)
})
test('Départ pendant le vote avant ou après le premier choix', () => {
  for (const voted of [true,false]) {
    const r = setup(4)
    all(r)
    const [a,b,c,d] = r.players
    step(r,a,'A');step(r,b,'A')
    if (voted) step(r,d,'B')
    else step(r,c,'B')
    r.leave(d)
    if (voted) step(r,c,'B')
    assert.equal(r.history.length,1)
    assert.equal(r.result.decision.id,'A')
    assert.equal(r.result.votes[1].count,1)
  }
})
test('Départ sous le minimum sans gagnant', () => {
  const r = setup(3)
  r.leave(r.players[0])
  assert.equal(r.phase,'CANCELLED')
  assert.match(render(r.view(r.players[0]),data),/Aucun gagnant/)
})
test('Départ pendant les déductions sans bloquer le classement', () => {
  const r = setup(4)
  r.change('FINAL_DEDUCTION')
  const guesses = Object.fromEntries(r.players.map(p=>[p.id,p.role.objectif.id]))
  for(const p of r.players.slice(1)) step(r,p,guesses)
  r.leave(r.players[0])
  assert.equal(r.table.length,3)
  assert.ok(r.table.every(p=>p.deduction===4))
})

test('API locale • vote, scores, fermeture au dernier départ', async () => {
  const a = await api({ op: 'create', name: 'A' })
  const code = a.state.code
  const players = [a]
  for (const name of ['B', 'C']) players.push(await api({ op: 'join', code, name }))
  const act = (p, phase, round, value = true) => api({ op: 'act', code, token: p.token, action: { phase, round, value } })
  await act(a, 'LOBBY', 0)
  for (const p of players) await act(p, 'ROLE_REVEAL', 0)
  for (const p of players) await act(p, 'VOTING', 1, 'B')
  for (const { token } of players) {
    const { state } = await api({ op: 'poll', code, token })
    assert.equal(state.result.votes[1].count, 3)
    assert.equal(state.me.score, data.c.points.initial + state.result.decision.consequences[state.me.role.objectif.id])
    assert.ok((await api({ op: 'leave', code, token })).left)
  }
  assert.match((await api({ op: 'poll', code, token: a.token })).error, /expirée/)
})

test('Résultats simultanés et passage à la manche suivante réservé à l’hôte', () => {
  const r = setup(4)
  all(r)
  const [host,b,c,d] = r.players
  step(r,b,'B')
  step(r,c,'A')
  assert.match(render(r.view(b),data), /value="B" checked><span class="my-vote">✓ Mon choix/)
  step(r,b,'A')
  step(r,host,'A')
  assert.match(render(r.view(b),data), /value="A" checked/)
  step(r,d,'B')
  assert.equal(r.phase,'ROUND_RESULT')
  for (const p of r.players) {
    const html = render(r.view(p),data)
    assert.match(html,/VOTE DU CONSEIL/)
    assert.doesNotMatch(html,/J’ai vu|Mon choix/)
    assert.equal(html.includes('Lancer la manche suivante'),p === host)
  }
  assert.throws(()=>step(r,b),/hôte/)
  assert.equal(r.round,1)
  step(r,host)
  assert.equal(r.round,2)
  assert.equal(r.view(b).count,0)
  assert.doesNotMatch(render(r.view(b),data),/ checked/)
})
test('Le nouvel hôte peut poursuivre après le départ du créateur', () => {
  const r = setup(4)
  all(r)
  all(r,'A')
  r.leave(r.players[0])
  assert.match(render(r.view(r.players[0]),data),/Lancer la manche suivante/)
  step(r,r.players[0])
  assert.equal(r.round,2)
})

test('Un clic répété envoie le même vote et une seule carte reste sélectionnée', async () => {
  const r = setup(3)
  all(r)
  const player = r.players[0], sent = []
  const screen = {querySelectorAll:()=>[],insertAdjacentHTML(){}}
  const elements = {screen, vote:{}, popup:{close(){},addEventListener(){}},
    credits:{},brand:{},notice:{dataset:{}}}
  const src = readFileSync('js/app.js','utf8').replace(/^import .*$/gm,'')
  const context = {
    document:{getElementById:id=>elements[id],addEventListener(){}},
    location:new URL('http://localhost/'),URL,localStorage:{getItem:()=>null},
    load:async()=>data,configure(){},btn:()=>'',render,window:{scrollTo(){}},
    clearTimeout(){},setTimeout(){},
    send:async ({action})=>{
      sent.push(action.value)
      r.act(player,action)
      return {state:r.view(player)}
    },initial:r.view(player)
  }
  await runInNewContext('(async()=>{' + src + ';session={};draw(initial)})()',context)
  const inputs = ['A','B'].map(value=>({value,name:'vote',closest:()=>({classList:{toggle(){}}})}))
  for (const target of [inputs[0],inputs[0],inputs[1]]) {
    inputs.forEach(i=>i.checked=i===target)
    elements.vote.onclick({target,currentTarget:{querySelectorAll:()=>inputs}})
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(screen.innerHTML.match(/class="card selected"/g)?.length,1)
    assert.ok(screen.innerHTML.includes('value="'+target.value+'" checked'))
  }
  assert.deepEqual(sent,['A','A','B'])
  assert.equal(r.view(player).count,1)
})
