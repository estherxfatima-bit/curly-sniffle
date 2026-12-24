import { useCallback, useEffect, useRef, useState } from 'react'

// Text that saves itself shortly after you stop typing, when you click away,
// and when you leave. state: '' | 'Saving…' | 'Saved' | 'Not saved'
export function useAutosave(initial, save) {
  const [text, setText] = useState(initial || '')
  const [state, setState] = useState('')
  const latest = useRef({ text: initial || '', saved: initial || '', save, timer: null })
  useEffect(() => { latest.current.save = save })

  const flush = useCallback(async () => {
    const l = latest.current
    clearTimeout(l.timer)
    if (l.text === l.saved) return
    const sending = l.text
    setState('Saving…')
    try {
      await l.save(sending)
      l.saved = sending
      setState(l.text === sending ? 'Saved' : 'Saving…')
    } catch { setState('Not saved. Keep this open and try again.') }
  }, [])

  const change = useCallback(value => {
    const l = latest.current
    l.text = value
    setText(value)
    clearTimeout(l.timer)
    l.timer = setTimeout(flush, 800)
  }, [flush])

  useEffect(() => {
    const hide = () => { if (document.visibilityState === 'hidden') flush() }
    document.addEventListener('visibilitychange', hide)
    return () => { document.removeEventListener('visibilitychange', hide); flush() }
  }, [flush])

  return { text, change, flush, state }
}
