import { useContext } from 'react'
import { ContexteApplication } from './magasinContexte'

export function useApp() {
  const contexte = useContext(ContexteApplication)
  if (!contexte) throw new Error('useApp doit être utilisé dans AppProvider.')
  return contexte
}
