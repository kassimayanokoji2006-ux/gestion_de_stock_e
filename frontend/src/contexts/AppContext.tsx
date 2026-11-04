import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { initialResources } from '../data/demoData'
import type { AppContextValue, Notice } from './contextStore'
import { AppContext } from './contextStore'
import type { DemoRecord, ResourceKey } from '../types'

export function AppProvider({ children }: { children: ReactNode }) {
  const [resources, setResources] = useState(initialResources)
  const [activeStore, setActiveStore] = useState('Magasin Analakely')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [signedIn, setSignedIn] = useState(false)
  const [cashSessionOpen, setCashSessionOpen] = useState(false)
  const [cashOpeningAmount, setCashOpeningAmount] = useState(0)
  const [notices, setNotices] = useState<Notice[]>([])

  const notify = useCallback<AppContextValue['notify']>((title, message, tone = 'info') => {
    setNotices((current) => [...current, { id: Date.now() + Math.random(), title, message, tone }])
  }, [])

  const dismissNotice = useCallback((id: number) => {
    setNotices((current) => current.filter((notice) => notice.id !== id))
  }, [])

  const addRecord = useCallback((key: ResourceKey, record: DemoRecord) => {
    setResources((current) => ({ ...current, [key]: [record, ...current[key]] }))
  }, [])

  const updateRecord = useCallback((key: ResourceKey, record: DemoRecord) => {
    setResources((current) => ({
      ...current,
      [key]: current[key].map((item) => item.id === record.id ? record : item),
    }))
  }, [])

  const startCashSession = useCallback((openingAmount: number) => {
    setCashOpeningAmount(openingAmount)
    setCashSessionOpen(true)
  }, [])

  const closeCashSession = useCallback(() => {
    setCashSessionOpen(false)
  }, [])

  const value = useMemo<AppContextValue>(() => ({
    resources,
    activeStore,
    setActiveStore,
    sidebarOpen,
    setSidebarOpen,
    signedIn,
    signInDemo: () => setSignedIn(true),
    signOut: () => setSignedIn(false),
    notices,
    notify,
    dismissNotice,
    addRecord,
    updateRecord,
    cashSessionOpen,
    cashOpeningAmount,
    startCashSession,
    closeCashSession,
  }), [resources, activeStore, sidebarOpen, signedIn, notices, notify, dismissNotice, addRecord, updateRecord, cashSessionOpen, cashOpeningAmount, startCashSession, closeCashSession])

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}
