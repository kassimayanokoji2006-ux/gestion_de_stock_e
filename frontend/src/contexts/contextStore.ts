import { createContext } from 'react'
import type { DemoRecord, ResourceKey } from '../types'

export type Notice = {
  id: number
  title: string
  message: string
  tone: 'success' | 'error' | 'info'
}

export type CashMovement = {
  id: string
  type: string
  amount: number
  reason: string
  time: string
}

export type AppContextValue = {
  resources: Record<ResourceKey, DemoRecord[]>
  companyResources: Record<ResourceKey, DemoRecord[]>
  openCashSessionCount: number
  openCashStores: string[]
  activeStore: string
  setActiveStore: (store: string) => void
  currentAccount: DemoRecord
  isOwner: boolean
  hasPermission: (permission: string | string[]) => boolean
  switchDemoAccount: (accountId: string) => void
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
  adjustStoreProductStock: (store: string, code: string, delta: number) => boolean
  cashSessionOpen: boolean
  cashOpeningAmount: number
  cashMovements: CashMovement[]
  startCashSession: (openingAmount: number) => void
  closeCashSession: () => void
  addCashMovement: (movement: CashMovement) => void
}

export const AppContext = createContext<AppContextValue | null>(null)
