import { useEffect, useState } from 'react'
import { whatYouSaid } from '../../lib/alerts'

// Shown above a reply, so you know what it's answering.
export default function YouSaid({ alert }) {
  const [said, setSaid] = useState(alert.metadata?.quote || null)
  useEffect(() => {
    let here = true
    whatYouSaid(alert).then(text => here && setSaid(text)).catch(() => {}) // the reply still reads fine without it
    return () => { here = false }
  }, [alert])
  return said ? <span className="you-said"><b>You said</b> {said}</span> : null
}
