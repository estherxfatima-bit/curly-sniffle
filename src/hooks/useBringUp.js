import { useEffect } from 'react'

// Scrolls to the debt, pot or investment that a goal sent you to.
export const useBringUp = id => useEffect(() => { if (id) document.getElementById(`mo-${id}`)?.scrollIntoView({ block: 'center' }) }, [id])
