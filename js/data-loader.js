export const files = ['config', 'personnages', 'evenements']
export function validate([c, roles, events]) {
  const check = (ok, msg) => { if (!ok) throw Error('Configuration invalide • ' + msg) }
  const int = Number.isSafeInteger
  const unique = (a, n, label) => check(Array.isArray(a) && a.length === n && a.every(x => typeof x.id === 'string' && x.id.trim()) && new Set(a.map(x => x.id)).size === n, label + ' • nombre ou identifiants')
  const fields = (x, list) => list.split(' ').forEach(k => check(typeof x[k] === 'string' && x[k].trim(), (x.id || 'config') + ' • ' + k))
  fields(c, 'nom slogan auteur editeur version')
  const { minimum: l, maximum: h } = c.joueurs, g = c.sauvegardeNoel, p = c.points
  check([l, h, c.nombreManches, c.nombrePersonnages, c.nombreEvenements, c.decisionsParEvenement, g.initiale, g.minimum, g.maximum, g.seuilVictoire, p.initial, p.bonneDeduction, p.discretion].every(int), 'paramètre entier attendu')
  check(l >= 2 && h >= l && h <= c.nombrePersonnages && c.objectifsParPersonnage === 1 && c.decisionsParEvenement >= 2 && c.decisionsParEvenement <= 26, 'joueurs, objectifs ou décisions')
  check(g.minimum === 0 && g.initiale > 0 && g.initiale <= g.maximum && g.seuilVictoire > 0 && g.seuilVictoire <= g.maximum, 'jauge')
  check(int(c.impactSansMajorite) && c.impactSansMajorite <= 0 && c.egaliteFinale === 'victoirePartagee', 'égalité')
  unique(roles, c.nombrePersonnages, 'personnages')
  unique(roles.map(r => r.objectif), roles.length, 'objectifs')
  for (const r of roles) {
    fields(r, 'nom titre description icone couleur image')
    fields(r.objectif, 'nom description')
    check(/^#[a-f0-9]{6}$/i.test(r.couleur), r.id + ' couleur')
  }
  unique(events, c.nombreEvenements, 'événements')
  let sum = 0
  for (const [cat, n] of Object.entries(c.selectionEvenements)) {
    check(int(n) && n >= 0 && events.filter(e => e.categorie === cat).length >= n, 'tirage ' + cat)
    sum += n
  }
  check(sum === c.nombreManches && sum > 0, 'nombre de manches')
  for (const e of events) {
    fields(e, 'titre description image categorie')
    check(Object.hasOwn(c.selectionEvenements, e.categorie) && int(e.impactInitial), e.id + ' catégorie ou impact')
    unique(e.decisions, c.decisionsParEvenement, e.id)
    for (const d of e.decisions) {
      fields(d, 'titre description')
      check(int(d.sauvegardeNoel) && d.sauvegardeNoel >= -1 && d.sauvegardeNoel <= 4 && Object.keys(d.consequences || {}).length === roles.length && roles.every(r => {
        let v = d.consequences[r.objectif.id]; return int(v) && Math.abs(v) <= 3
      }), e.id + ' • décision ' + d.id + ' • conséquences')
    }
  }
  return { c, roles, events }
}
export async function load() {
  return validate(await Promise.all(files.map(async f => {
    try { const r = await fetch('data/' + f + '.json', { cache: 'no-store' }); if (!r.ok) throw Error(r.status); return await r.json() }
    catch (e) { throw Error(f + '.json • ' + e.message) }
  })))
}
export function fingerprint([{ serveur, ...config }, ...rest]) {
  const raw = [config, ...rest]
  let n = 2166136261
  for (const ch of JSON.stringify(raw)) n = Math.imul(n ^ ch.codePointAt(0), 16777619)
  return n.toString(16)
}
