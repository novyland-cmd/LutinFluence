import { fingerprint } from './data-loader.js'
let endpoint, version
export function configure({ c, roles, events }) {
  const remote = location.protocol === 'https:' && location.hostname !== 'localhost'
  const base = remote ? c.serveur : ''
  endpoint = base.replace(/\/$/, '') + '/api'
  version = fingerprint([c, roles, events])
}
export async function send(payload) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 9000)
  try {
    const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, version }), signal: controller.signal })
    const result = await response.json()
    if (result.error) throw Error(result.error)
    return result
  } catch (e) {
    if (['SyntaxError', 'AbortError', 'TypeError'].includes(e.name)) throw Error('Serveur inaccessible. Vérifiez la connexion.')
    throw e
  } finally { clearTimeout(timer) }
}
export function invitation(code) {
  const url = new URL(location.href)
  url.search = ''; url.hash = ''
  url.searchParams.set('p', code)
  return url.href
}
export async function share(url, code) {
  if (navigator.share) await navigator.share({ title: 'Lutinfluence', text: 'Rejoins ma partie ' + code, url })
  else await navigator.clipboard.writeText(url)
}
