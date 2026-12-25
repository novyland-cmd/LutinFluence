import { invitation } from './multiplayer.js'
export const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
export const btn = (id, label, disabled = false) => `<button type="button" id="${id}" ${disabled ? 'disabled' : ''}>${label}</button>`
const num = n => n > 0 ? '+' + n : String(n)
const delta = n => `<b class="${n > 0 ? 'plus' : n < 0 ? 'minus' : 'zero'}">${num(n)}</b>`
const art = o => `<div class="art"><span>${o.icone}</span><img alt="" src="${esc(o.image)}"></div>`
export const secret = p => `<div style="color:${p.role.couleur}">${art(p.role)}<h2>${p.role.nom}</h2><strong>${p.role.titre}</strong></div><p>${p.role.description}</p><small>MON OBJECTIF SECRET</small><h3>${p.role.icone} ${p.role.objectif.nom}</h3><p>${p.role.objectif.description}</p>Mon score • ${p.score}`
export function rules(c) {
  const g = c.sauvegardeNoel
  return `<h2>Règles du jeu</h2><p>Le père Noël part bientôt. Sous chaque bonnet se cache une ambition secrète !</p>
 <h3>Sauvez Noël ensemble</h3><p>La jauge commence à ${g.initiale}/${g.maximum}. À zéro, tout le monde perd immédiatement. Après ${c.nombreManches} manches, il faut au moins ${g.seuilVictoire} pour sauver Noël.</p>
 <h3>Défendez votre objectif</h3><p>Chaque événement modifie la jauge dès son apparition. Discutez, puis touchez une réponse pour voter en secret. Vous pouvez changer de réponse jusqu’au dernier vote, qui clôt le scrutin immédiatement. La décision qui reçoit le plus de voix s’applique à tous. À quatre joueurs, un vote de 2–1–1 suffit pour l’emporter. Si plusieurs décisions arrivent à égalité en tête, Noël perd ${Math.abs(c.impactSansMajorite)} point${c.impactSansMajorite < -1 ? 's' : ''} et les scores personnels restent inchangés.</p>
 <p>Ajoutez à votre score la valeur de votre objectif sur la carte retenue. Votre score peut devenir négatif.</p>
 <p>Votre choix reste surligné jusqu’à ce que vous le changiez ou que tout le monde ait voté. Les résultats s’affichent alors sur tous les écrans. Seul l’hôte peut poursuivre la partie.</p>
 <h3>Démasquez les lutins</h3><p>Si Noël est sauvé, devinez l’objectif de chaque adversaire. Chaque bonne réponse rapporte ${c.points.bonneDeduction} point(s). Chaque adversaire qui se trompe à votre sujet vous rapporte ${c.points.discretion} point(s). Le meilleur total remporte le titre de Lutin de l’année. Les ex æquo partagent la victoire.</p>`
}
function lobby(s, c) {
  const host = s.me.id === s.host, url = invitation(s.code)
  return `<article><small>CODE DE PARTIE</small><h2 class="code">${s.code}</h2>
 ${host ? `<div id="qr"></div><input readonly aria-label="Lien d’invitation" value="${esc(url)}">${btn('share', 'Partager le lien')}` : ''}
 <h3>Conseil des lutins • ${s.players.length}/${c.joueurs.maximum}</h3>
 ${s.players.map(p => `<p class="row">${esc(p.name)} ${p.id === s.host ? '♛' : ''}<small>${p.online ? 'En ligne' : 'Hors ligne'}</small></p>`).join('')}
 ${host ? btn('start', 'Commencer la partie', s.players.length < c.joueurs.minimum || s.players.some(p => !p.online)) : 'En attente de l’hôte…'}
 <p>Minimum de ${c.joueurs.minimum} joueurs</p></article>`
}
function card(d, roles) {
  return `<strong>${d.id} · ${d.titre}</strong><p>${d.description}</p>Noël ${delta(d.sauvegardeNoel)}
 <div class="effects">${roles.map(r => `<span>${r.icone} ${r.objectif.nom} ${delta(d.consequences[r.objectif.id])}</span>`).join('')}</div>`
}
function results(s) {
  const { votes, decision: d, impact } = s.result
  return `<article><small>VOTE DU CONSEIL</small><h2>${d ? d.titre : 'Égalité en tête'}</h2>
 ${votes.map(v => v.id + ' · ' + v.count).join('　')}${d ? '' : '<p>Aucune décision retenue. Les scores personnels restent inchangés.</p>'}
 <h3>Noël ${delta(impact)} · Mon score ${delta(d ? d.consequences[s.me.role.objectif.id] : 0)}</h3></article>`
}
export function render(s, { c, roles }) {
  const { phase, me, event: e } = s
  if (phase === 'CANCELLED') return `<article><h2>Partie interrompue</h2>Un départ a réduit le conseil à moins de ${c.joueurs.minimum} joueurs. Aucun gagnant.</article>` + btn('home', 'Retour à l’accueil')
  if (phase === 'LOBBY') return lobby(s, c)
  const g = c.sauvegardeNoel
  const status = `<div class="status"><div class="row">Manche ${s.round}/${c.nombreManches}<strong>Noël ${s.gauge}/${g.maximum}</strong><span>Score · ${me.score}</span></div>
 <meter min="0" max="${g.maximum}" value="${s.gauge}" low="${g.seuilVictoire}" optimum="${g.maximum}"></meter>
 ${phase === 'VOTING' ? s.count + '/' + s.players.length + ' votes reçus · Le choix seul en tête l’emporte · ' : ''}Objectif collectif ≥ ${g.seuilVictoire}
 <button id="secret" type="button" aria-haspopup="dialog" aria-controls="popup">Mon lutin et mon objectif</button></div>`
  const wait = `<article>Confirmations · ${s.count}/${s.players.length}<p>En attente des autres lutins…</p></article>`
  const ack = label => me.done ? wait : btn('ok', label)
  if (s.table) {
    const won = phase === 'GAME_OVER_SUCCESS'
    return status + `<article><h2>${won ? 'Noël est sauvé !' : 'Noël est compromis !'}</h2>
 ${won ? '<strong>Lutin de l’année</strong><h3>' + s.table.filter(p => p.total === s.table[0].total).map(p => esc(p.name)).join(' et ') + '</h3>' : (s.result ? 'Le conseil a terminé à ' + s.gauge + '.' : e.titre + ' · ' + num(e.impactInitial)) + ' Aucun gagnant.'}</article>` +
      (!won && s.result ? results(s) : '') + s.table.map(p => `<article><h3>${p.role.icone} ${esc(p.name)} · ${p.total} pts</h3>${p.role.nom} · ${p.role.objectif.nom}<p>Personnel ${p.score} · Déduction ${p.deduction} · Discrétion ${p.discretion}</p></article>`).join('') + btn('home', 'Retour à l’accueil')
  }
  if (phase === 'ROLE_REVEAL') return status + (me.done ? wait : `<article><small>POUR VOS YEUX SEULEMENT</small>${secret(me)}</article>` + ack('Je suis prêt'))
  if (phase === 'ROUND_RESULT') {
    const last = s.round === c.nombreManches
    const label = !last ? 'Lancer la manche suivante' :
      s.gauge >= g.seuilVictoire ? 'Passer aux déductions' : 'Voir le bilan final'
    const host = s.players.find(p => p.id === s.host)
    return status + results(s) + (me.id === s.host ? btn('ok', label) :
      `<p>En attente de l’hôte (${esc(host.name)}) pour ${last ? 'poursuivre la partie' : 'lancer la manche suivante'}…</p>`)
  }
  if (phase === 'FINAL_DEDUCTION') return status + '<article><h2>Noël est sauvé !</h2>Quel objectif cachait chaque lutin ?</article>' + (me.done ? wait : `<form id="guess"><article>${s.players.filter(p => p.id !== me.id).map(p => `<label>${esc(p.name)}<select required name="${p.id}"><option value="">Choisir un objectif</option>${roles.map(r => `<option value="${r.objectif.id}">${r.icone} ${r.objectif.nom}</option>`).join('')}</select></label>`).join('')}</article><button>Confirmer mes déductions</button></form>`)
  return status + `<article>${art(e)}<h2>${e.titre}</h2>${e.description}<p>Impact déjà appliqué · Noël ${delta(e.impactInitial)}</p></article>
 <p>${me.done ? "Vote enregistré. Vous pouvez changer de réponse jusqu’au dernier vote." : "Touchez une réponse pour voter. Le dernier vote clôt le scrutin."}</p><div id="vote">${e.decisions.map(d => `<label class="card${me.vote === d.id ? " selected" : ""}"><input required type="radio" name="vote" value="${d.id}"${me.vote === d.id ? " checked" : ""}><span class="my-vote">✓ Mon choix</span>${card(d, roles)}</label>`).join('')}</div>`
}
