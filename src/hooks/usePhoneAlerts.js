import { useCallback, useEffect, useState } from 'react'
import { isInstalled, isIPhone } from '../lib/install'
import { isSubscribed, subscribeToPush, unsubscribeFromPush } from '../lib/pushNotifications'


// Whether alerts reach this phone or computer when Life OS is closed.
// install: an iPhone that needs Life OS on its Home Screen first.
export function usePhoneAlerts(userId) {
  const [state, setState] = useState('checking') // checking, on, off, blocked, install, none
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  useEffect(() => {
    let live = true
    const check = async () => {
      // Safari on an iPhone can't do alerts until Life OS has its own icon.
      if (isIPhone() && !isInstalled()) return 'install'
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'none'
      if (Notification.permission === 'denied') return 'blocked'
      return Notification.permission === 'granted' && await isSubscribed() ? 'on' : 'off'
    }
    check().catch(() => 'none').then(s => { if (live) setState(s) })
    return () => { live = false }
  }, [])
  const turnOn = useCallback(async () => {
    setBusy(true); setProblem('')
    try {
      if (await Notification.requestPermission() !== 'granted') setState(Notification.permission === 'denied' ? 'blocked' : 'off')
      else { await subscribeToPush(userId); setState('on') }
    } catch { setProblem("That didn't work. Refresh the page and try again.") }
    setBusy(false)
  }, [userId])
  const turnOff = useCallback(async () => {
    setBusy(true); setProblem('')
    try { await unsubscribeFromPush(userId); setState('off') } catch { setProblem("That didn't work. Try again.") }
    setBusy(false)
  }, [userId])
  return { state, busy, problem, turnOn, turnOff }
}
