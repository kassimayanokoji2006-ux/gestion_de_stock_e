import { createContext } from 'react'
import type { DemoRecord, ResourceKey } from '../types'

export type Notice = {
  id: number
  title: string
  message: string
  tone: 'success' | 'error' | 'info'
}

export type AppContextValue = {
  resources: Record<ResourceKey, DemoRecord[]>
  activeStore: string
  setActiveStore: (store: string) => void
  sidebarOpen: boolean
  setSidebarOpen: (open: boolean) => void
  signedIn: boolean
  signInDemo: () => void
  signOut: () => void
  notices: Notice[]
  notify: (title: string, message: string, tone?: Notice['tone']) => void
  dismissNotice: (id: number) => void
  addRecord: (key: ResourceKey, record: DemoRecord) => void
  updateRecord: (key: ResourceKey, record: DemoRecord) => void
  cashSessionOpen: boolean
  cashOpeningAmount: number
  startCashSession: (openingAmount: number) => void
  closeCashSession: () => void
}

export const AppContext = createContext<AppContextValue | null>(null)
