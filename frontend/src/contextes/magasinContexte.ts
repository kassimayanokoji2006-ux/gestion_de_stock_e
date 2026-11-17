import { createContext } from 'react'
import type { EnregistrementDemo, CleRessource } from '../types'

export type Notification = {
  id: number
  title: string
  message: string
  tone: 'success' | 'error' | 'info'
}

export type MouvementCaisse = {
  id: string
  type: string
  amount: number
  reason: string
  time: string
}

export type ValeurContexteApplication = {
  resources: Record<CleRessource, EnregistrementDemo[]>
  companyResources: Record<CleRessource, EnregistrementDemo[]>
  openCashSessionCount: number
  openCashStores: string[]
  activeStore: string
  setActiveStore: (magasin: string) => void
  currentAccount: EnregistrementDemo
  isOwner: boolean
  hasPermission: (autorisation: string | string[]) => boolean
  sidebarOpen: boolean
  setSidebarOpen: (ouvrir: boolean) => void
  signedIn: boolean
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
  notices: Notification[]
  notify: (titre: string, message: string, ton?: Notification['tone']) => void
  dismissNotice: (identifiant: number) => void
  addRecord: (cle: CleRessource, enregistrement: EnregistrementDemo) => void
  updateRecord: (cle: CleRessource, enregistrement: EnregistrementDemo) => void
  adjustStoreProductStock: (magasin: string, code: string, delta: number) => boolean
  cashSessionOpen: boolean
  cashOpeningAmount: number
  cashMovements: MouvementCaisse[]
  startCashSession: (openingMontant: number) => void
  closeCashSession: (countedAmount: number, expectedAmount: number) => void
  addCashMovement: (mouvement: MouvementCaisse) => void
  refreshData: () => Promise<boolean>
  refreshSalesData: () => Promise<boolean>
}

export const ContexteApplication = createContext<ValeurContexteApplication | null>(null)
