import { createContext, useContext, useMemo } from 'react'
import { format } from 'date-fns'
import { useStored } from './useStored'

// How much you've got in you today. It's normal until you say, and normal again tomorrow.
const Energy = createContext({ list: [], ready: false })

export function EnergyProvider({ userId, children }) {
  const { value, save } = useStored(userId, 'energy')
  const state = useMemo(() => ({
    list: value || [], ready: value !== undefined,
    async set(level) {
      if (value === undefined) throw new Error('That didn’t save. Refresh the page and try again.')
      const day = format(new Date(), 'yyyy-MM-dd'), rest = value.filter(e => e.day !== day)
      await save(level ? [...rest, { day, level }].slice(-180) : rest)
    },
  }), [value, save])
  return <Energy.Provider value={state}>{children}</Energy.Provider>
}
// eslint-disable-next-line react-refresh/only-export-components
export function useEnergy() {
  const { list, ready, set } = useContext(Energy), chosen = list.find(e => e.day === format(new Date(), 'yyyy-MM-dd'))?.level || null
  return { ready, set, chosen, low: chosen === 'low', up: chosen === 'up' }
}
