import { createContext } from 'react'
import type { EnregistrementDemo, CleRessource } from '../types'
import type { MouvementCaissePersistant, SessionCaisse, TypeMouvementCaisse } from '../services/caisse'

export type Notification = {
  id: number
  title: string
  message: string
  tone: 'success' | 'error' | 'info'
}

export type MouvementCaisse = MouvementCaissePersistant

export type ValeurContexteApplication = {
  resources: Record<CleRessource, EnregistrementDemo[]>
  notificationsError: boolean
  notificationsLoading: boolean
  companyResources: Record<CleRessource, EnregistrementDemo[]>
  openCashSessionCount: number
  openCashStores: string[]
  activeStore: string
  setActiveStore: (magasin: string) => void
  companyName: string
  setCompanyName: (name: string) => void
  currentAccount: EnregistrementDemo
  isOwner: boolean
  hasPermission: (autorisation: string | string[]) => boolean
  sidebarOpen: boolean
  setSidebarOpen: (ouvrir: boolean) => void
  signedIn: boolean
  signIn: (email: string, password: string) => Promise<boolean>
  signOut: () => Promise<void>
  notices: Notification[]
  notify: (titre: string, message: string, ton?: Notification['tone']) => void
  dismissNotice: (identifiant: number) => void
  addRecord: (cle: CleRessource, enregistrement: EnregistrementDemo) => void
  addReceivedPurchase: (purchase: Record<string, unknown>) => void
  updateRecord: (cle: CleRessource, enregistrement: EnregistrementDemo) => void
  deleteRecord: (cle: CleRessource, enregistrement: EnregistrementDemo) => Promise<void>
  adjustStoreProductStock: (magasin: string, code: string, delta: number) => boolean
  cashSessionOpen: boolean
  cashSessionNeedsClosing: boolean
  cashOpeningAmount: number
  cashSession: SessionCaisse | null
  cashSessions: SessionCaisse[]
  cashMovements: MouvementCaisse[]
  startCashSession: (openingAmount: number, comment: string) => Promise<SessionCaisse>
  closeCashSession: (countedAmount: number, expectedAmount: number, reason: string) => Promise<SessionCaisse>
  addCashMovement: (type: TypeMouvementCaisse, amount: number, reason: string) => Promise<void>
  refreshData: () => Promise<boolean>
  refreshSalesData: (silent?: boolean) => Promise<boolean>
}

export const ContexteApplication = createContext<ValeurContexteApplication | null>(null)
