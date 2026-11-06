import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { ALL_STORES, createStoreResources, demoStoreNames, initialResources, initialResourcesByStore } from '../data/demoData'
import type { AppContextValue, CashMovement, Notice } from './contextStore'
import { AppContext } from './contextStore'
import type { DemoRecord, ResourceKey } from '../types'

const resourceKeys: ResourceKey[] = [
  'products',
  'stores',
  'suppliers',
  'customers',
  'sales',
  'purchases',
  'stock',
  'receivables',
  'payments',
  'expenses',
  'notifications',
  'users',
  'activity',
]

type CashSession = {
  open: boolean
  openingAmount: number
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [resourcesByStore, setResourcesByStore] = useState(initialResourcesByStore)
  const [storeRecords, setStoreRecords] = useState(initialResources.stores)
  const [users, setUsers] = useState(initialResources.users)
  const [activeStore, setActiveStore] = useState('Magasin Analakely')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [signedIn, setSignedIn] = useState(false)
  const [currentAccountId, setCurrentAccountId] = useState('USR-001')
  const [cashSessions, setCashSessions] = useState<Record<string, CashSession>>(() => Object.fromEntries(
    demoStoreNames.map((store) => [store, { open: false, openingAmount: 0 }]),
  ))
  const [cashMovementsByStore, setCashMovementsByStore] = useState<Record<string, CashMovement[]>>({})
  const [notices, setNotices] = useState<Notice[]>([])

  const resources = useMemo(() => {
    const scopedStores = activeStore === ALL_STORES
      ? Object.keys(resourcesByStore)
      : [activeStore]
    const scopedResources = {} as Record<ResourceKey, DemoRecord[]>

    for (const key of resourceKeys) {
      if (key === 'stores') {
        scopedResources[key] = storeRecords
      } else if (key === 'users') {
        scopedResources[key] = users
      } else {
        scopedResources[key] = scopedStores.flatMap((store) => resourcesByStore[store]?.[key] ?? [])
      }
    }

    return scopedResources
  }, [activeStore, resourcesByStore, storeRecords, users])

  const companyResources = useMemo(() => {
    const allResources = {} as Record<ResourceKey, DemoRecord[]>
    for (const key of resourceKeys) {
      if (key === 'stores') {
        allResources[key] = storeRecords
      } else if (key === 'users') {
        allResources[key] = users
      } else {
        allResources[key] = Object.values(resourcesByStore).flatMap((storeResources) => storeResources[key])
      }
    }
    return allResources
  }, [resourcesByStore, storeRecords, users])
  const openCashStores = Object.entries(cashSessions)
    .filter(([store, session]) => session.open && storeRecords.some((record) => record.name === store && record.status === 'Actif'))
    .map(([store]) => store)
  const openCashSessionCount = openCashStores.length

  const currentAccount = users.find((user) => user.id === currentAccountId && user.status === 'Actif') ?? users[0]
  const isOwner = currentAccount.accountType === 'Propriétaire'
  const accountStoreIds = useMemo(() => new Set(String(currentAccount.storeIds ?? '').split(',').filter(Boolean)), [currentAccount.storeIds])

  const selectActiveStore = useCallback((storeName: string) => {
    if (storeName === ALL_STORES && isOwner) {
      setActiveStore(storeName)
      return
    }
    const store = storeRecords.find((item) => item.name === storeName && item.status === 'Actif')
    if (!store || (!isOwner && !accountStoreIds.has(store.id))) return
    setActiveStore(storeName)
  }, [accountStoreIds, isOwner, storeRecords])

  const hasPermission = useCallback<AppContextValue['hasPermission']>((permission) => {
    if (isOwner) return true
    const granted = new Set(String(currentAccount.permissions ?? '').split(',').map((item) => item.trim()).filter(Boolean))
    return (Array.isArray(permission) ? permission : [permission]).some((item) => granted.has(item))
  }, [currentAccount, isOwner])

  const cashSession = useMemo(() => activeStore === ALL_STORES
    ? { open: false, openingAmount: 0 }
    : cashSessions[activeStore] ?? { open: false, openingAmount: 0 }, [activeStore, cashSessions])
  const cashMovements = useMemo(() => activeStore === ALL_STORES
    ? Object.values(cashMovementsByStore).flat()
    : cashMovementsByStore[activeStore] ?? [], [activeStore, cashMovementsByStore])

  const notify = useCallback<AppContextValue['notify']>((title, message, tone = 'info') => {
    setNotices((current) => [...current, { id: Date.now() + Math.random(), title, message, tone }])
  }, [])

  const dismissNotice = useCallback((id: number) => {
    setNotices((current) => current.filter((notice) => notice.id !== id))
  }, [])

  const addRecord = useCallback((key: ResourceKey, record: DemoRecord) => {
    if (key === 'stores') {
      const storeName = String(record.name ?? '').trim()
      setStoreRecords((current) => [...current, record])
      if (storeName) {
        setResourcesByStore((current) => current[storeName]
          ? current
          : { ...current, [storeName]: createStoreResources(storeName, Object.keys(current).length) })
        setCashSessions((current) => ({ ...current, [storeName]: { open: false, openingAmount: 0 } }))
      }
      return
    }
    if (key === 'users') {
      setUsers((current) => [record, ...current])
      return
    }
    if (key === 'products') {
      if (!activeStore || activeStore === ALL_STORES || !resourcesByStore[activeStore]) {
        notify('Magasin requis', 'Sélectionnez un magasin pour définir le stock initial du nouveau produit.', 'error')
        return
      }
      setResourcesByStore((current) => Object.fromEntries(Object.entries(current).map(([store, storeResources]) => {
        const stock = store === activeStore ? Number(record.stock ?? 0) : 0
        const storeId = store.replace(/[^A-Z0-9]/gi, '').toUpperCase()
        const product = {
          ...record,
          id: `${record.id}-${storeId}`,
          store,
          stock,
          status: stock === 0 ? 'Rupture' : stock <= 12 ? 'Stock bas' : 'Actif',
        }
        return [store, { ...storeResources, products: [product, ...storeResources.products] }]
      })))
      return
    }

    const recordStore = typeof record.store === 'string' && record.store !== ALL_STORES && resourcesByStore[record.store]
      ? record.store
      : activeStore
    const selectedStores = recordStore === ALL_STORES ? Object.keys(resourcesByStore) : [recordStore]
    setResourcesByStore((current) => {
      const next = { ...current }
      for (const store of selectedStores) {
        const storeResources = next[store] ?? createStoreResources(store, Object.keys(next).length)
        const scopedRecord = {
          ...record,
          id: recordStore === ALL_STORES ? `${record.id}-${store.replace(/[^A-Z0-9]/gi, '').slice(0, 3).toUpperCase()}` : record.id,
          store,
        }
        next[store] = { ...storeResources, [key]: [scopedRecord, ...storeResources[key]] }
      }
      return next
    })
  }, [activeStore, resourcesByStore, notify])

  const updateRecord = useCallback((key: ResourceKey, record: DemoRecord) => {
    if (key === 'users') {
      setUsers((current) => current.map((user) => user.id === record.id ? record : user))
      return
    }
    if (key === 'stores') {
      const previous = storeRecords.find((item) => item.id === record.id)
      const oldName = String(previous?.name ?? '')
      const newName = String(record.name ?? oldName)
      setStoreRecords((current) => current.map((item) => item.id === record.id ? record : item))
      if (record.status === 'Inactif' && activeStore === oldName) {
        const nextStore = storeRecords.find((item) => item.id !== record.id && item.status === 'Actif')
        setActiveStore(String(nextStore?.name ?? ALL_STORES))
      }
      if (oldName && newName && oldName !== newName) {
        setUsers((current) => current.map((user) => {
          const assignedStores = String(user.storeIds ?? '').split(',').filter(Boolean)
          const names = assignedStores.map((storeId) => (
            storeId === record.id
              ? newName
              : String(storeRecords.find((store) => store.id === storeId)?.name ?? '')
          )).filter(Boolean)
          return { ...user, stores: names.join(', ') }
        }))
        setResourcesByStore((current) => {
          const previousResources = current[oldName]
          if (!previousResources) return current
          const renamedResources = {} as Record<ResourceKey, DemoRecord[]>
          for (const resourceKey of resourceKeys) {
            renamedResources[resourceKey] = resourceKey === 'stores'
              ? storeRecords.map((item) => item.id === record.id ? record : item)
              : previousResources[resourceKey].map((item) => ({
                ...item,
                ...(item.store === oldName ? { store: newName } : {}),
              }))
          }
          const next = { ...current, [newName]: renamedResources }
          delete next[oldName]
          return next
        })
        setCashSessions((current) => {
          const next = { ...current, [newName]: current[oldName] ?? { open: false, openingAmount: 0 } }
          delete next[oldName]
          return next
        })
        setCashMovementsByStore((current) => {
          const next = { ...current, [newName]: current[oldName] ?? [] }
          delete next[oldName]
          return next
        })
        setActiveStore((current) => current === oldName ? newName : current)
      }
      return
    }

    if (key === 'products') {
      const currentProduct = Object.values(resourcesByStore)
        .flatMap((storeResources) => storeResources.products)
        .find((product) => product.id === record.id)
      const productCode = String(currentProduct?.code ?? record.code)
      setResourcesByStore((current) => Object.fromEntries(Object.entries(current).map(([store, storeResources]) => {
        const existing = storeResources.products.find((product) => product.code === productCode)
        if (!existing) return [store, storeResources]
        const stock = existing.id === record.id ? Number(record.stock) : Number(existing.stock)
        return [store, {
          ...storeResources,
          products: storeResources.products.map((product) => product.code !== productCode ? product : {
            ...record,
            id: product.id,
            store,
            stock,
            status: stock === 0 ? 'Rupture' : stock <= 12 ? 'Stock bas' : 'Actif',
          }),
        }]
      })))
      return
    }

    setResourcesByStore((current) => {
      const next = { ...current }
      for (const store of Object.keys(current)) {
        const storeResources = current[store]
        if (storeResources[key].some((item) => item.id === record.id)) {
          next[store] = {
            ...storeResources,
            [key]: storeResources[key].map((item) => item.id === record.id ? record : item),
          }
        }
      }
      return next
    })
  }, [activeStore, resourcesByStore, storeRecords])

  const adjustStoreProductStock = useCallback((store: string, code: string, delta: number) => {
    const product = resourcesByStore[store]?.products.find((item) => item.code === code)
    if (!product) return false

    setResourcesByStore((current) => {
      const storeResources = current[store]
      if (!storeResources) return current
      const nextStock = Math.max(0, Number(product.stock) + delta)
      return {
        ...current,
        [store]: {
          ...storeResources,
          products: storeResources.products.map((item) => item.id === product.id ? {
            ...item,
            stock: nextStock,
            status: nextStock === 0 ? 'Rupture' : nextStock <= 12 ? 'Stock bas' : 'Actif',
          } : item),
        },
      }
    })
    return true
  }, [resourcesByStore])

  const startCashSession = useCallback((openingAmount: number) => {
    if (!activeStore || activeStore === ALL_STORES) return
    setCashSessions((current) => ({
      ...current,
      [activeStore]: { open: true, openingAmount },
    }))
  }, [activeStore])

  const closeCashSession = useCallback(() => {
    if (!activeStore || activeStore === ALL_STORES) return
    setCashSessions((current) => ({
      ...current,
      [activeStore]: { ...current[activeStore], open: false },
    }))
  }, [activeStore])

  const addCashMovement = useCallback((movement: CashMovement) => {
    if (!activeStore || activeStore === ALL_STORES) return
    setCashMovementsByStore((current) => ({
      ...current,
      [activeStore]: [movement, ...(current[activeStore] ?? [])],
    }))
  }, [activeStore])

  const switchDemoAccount = useCallback((accountId: string) => {
    const account = users.find((user) => user.id === accountId && user.status === 'Actif')
    if (!account) return
    setCurrentAccountId(account.id)
    if (account.accountType !== 'Propriétaire') {
      const assignedStoreIds = String(account.storeIds ?? '').split(',').filter(Boolean)
      const activeAssignedStores = storeRecords.filter((store) => assignedStoreIds.includes(store.id) && store.status === 'Actif')
      setActiveStore(activeAssignedStores.length === 1 ? String(activeAssignedStores[0].name) : '')
    }
  }, [storeRecords, users])

  const signOut = useCallback(() => {
    setSignedIn(false)
    setCurrentAccountId('USR-001')
    setActiveStore('Magasin Analakely')
  }, [])

  const value = useMemo<AppContextValue>(() => ({
    resources,
    companyResources,
    openCashSessionCount,
    openCashStores,
    activeStore,
    setActiveStore: selectActiveStore,
    currentAccount,
    isOwner,
    hasPermission,
    switchDemoAccount,
    sidebarOpen,
    setSidebarOpen,
    signedIn,
    signInDemo: () => setSignedIn(true),
    signOut,
    notices,
    notify,
    dismissNotice,
    addRecord,
    updateRecord,
    adjustStoreProductStock,
    cashSessionOpen: cashSession.open,
    cashOpeningAmount: cashSession.openingAmount,
    cashMovements,
    startCashSession,
    closeCashSession,
    addCashMovement,
  }), [
    resources,
    companyResources,
    openCashSessionCount,
    openCashStores,
    activeStore,
    selectActiveStore,
    currentAccount,
    isOwner,
    hasPermission,
    switchDemoAccount,
    signOut,
    sidebarOpen,
    signedIn,
    notices,
    notify,
    dismissNotice,
    addRecord,
    updateRecord,
    adjustStoreProductStock,
    cashSession,
    cashMovements,
    startCashSession,
    closeCashSession,
    addCashMovement,
  ])

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}
