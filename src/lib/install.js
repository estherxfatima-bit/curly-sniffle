// Adding Life OS to a Home Screen or computer. Chrome and Android offer a real
// button and hand it over early, so it's caught here before React starts.
// iPhones have no such thing: only the person can do it, from the Share menu.
let offer = null
const listeners = new Set()
const tell = () => listeners.forEach(f => f())

window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; tell() })
window.addEventListener('appinstalled', () => { offer = null; tell() })

export const watchInstall = f => { listeners.add(f); return () => listeners.delete(f) }
export const canInstall = () => !!offer
export async function install() {
  const mine = offer
  offer = null
  await mine?.prompt()
  tell()
}
export const isIPhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
