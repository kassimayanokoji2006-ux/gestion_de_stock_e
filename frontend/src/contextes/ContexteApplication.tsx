import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { ValeurContexteApplication, MouvementCaisse, Notification } from './magasinContexte'
import { ContexteApplication } from './magasinContexte'
import type { EnregistrementDemo, CleRessource } from '../types'
import { apiClient, connecter, deconnecter, hasToken, type ApiUser } from '../services/api'
import { TOUS_MAGASINS } from '../donnees/donneesDemo'

const resourceEndpoints: Partial<Record<CleRessource, string>> = {
  products: '/products/',
  stores: '/stores/',
  suppliers: '/suppliers/',
  customers: '/customers/',
  sales: '/sales/',
  purchases: '/purchases/',
  stock: '/stock-movements/',
  payments: '/payments/',
  expenses: '/expenses/',
  users: '/users/',
  activity: '/activity-logs/',
}

function paymentMethodLabel(method: unknown) {
  const labels: Record<string, string> = {
    cash: 'Espèces',
    mvola: 'MVola',
    orange_money: 'Orange Money',
    airtel_money: 'Airtel Money',
    bank_transfer: 'Virement',
    cheque: 'Chèque',
    card: 'Carte bancaire',
  }
  return labels[String(method ?? '')] ?? ''
}

const emptyResources = (): Record<CleRessource, EnregistrementDemo[]> => ({
  products: [],
  stores: [],
  suppliers: [],
  customers: [],
  sales: [],
  purchases: [],
  stock: [],
  receivables: [],
  payments: [],
  expenses: [],
  notifications: [],
  users: [],
  activity: [],
})

const roleLabels: Record<ApiUser['role'], string> = {
  owner: 'Propriétaire',
  manager: 'Responsable',
  cashier: 'Caissier',
  storekeeper: 'Magasinier',
  accountant: 'Comptable',
}

const permissionRoles: Record<string, ApiUser['role'][]> = {
  Vendre: ['owner', 'manager', 'cashier'],
  'Ouvrir et clôturer sa caisse': ['owner', 'manager', 'cashier'],
  'Gérer les produits et les prix': ['owner', 'manager'],
  'Réceptions et mouvements de stock': ['owner', 'manager', 'storekeeper'],
  'Ajuster le stock et valider les inventaires': ['owner', 'manager', 'storekeeper'],
  'Achats et fournisseurs': ['owner', 'manager', 'storekeeper', 'accountant'],
  'Consulter clients et crédit': ['owner', 'manager', 'cashier', 'accountant'],
  'Gérer clients et crédit': ['owner', 'manager', 'accountant'],
  'Clients et crédit': ['owner', 'manager', 'cashier', 'accountant'],
  Dépenses: ['owner', 'manager', 'accountant'],
  'Rapports et exports': ['owner', 'manager', 'accountant'],
}

function formaterEnregistrement(cle: CleRessource, record: Record<string, unknown>, storeNames: Map<number, string>, stockRows: Record<string, unknown>[] = []): EnregistrementDemo {
  const id = String(record.id)
  const storeId = Number(record.store)
  const store = storeNames.get(storeId) ?? ''
  const status = String(record.status ?? 'active')
  const statusLabel = status === 'active' ? 'Actif' : status === 'inactive' ? 'Inactif' : status
  if (cle === 'products') {
    const stockRow = stockRows.find((row) => String(row.product) === id && Number(row.store) === storeId)
    return {
      id,
      storeProductId: Number(stockRow?.id ?? 0),
      code: String(record.code ?? ''),
      barcode: String(record.barcode ?? ''),
      name: String(record.name ?? ''),
      image: String(record.image ?? ''),
      category: String(record.category_name ?? ''),
      stock: Number(stockRow?.on_hand_quantity ?? 0),
      reorderLevel: Number(stockRow?.reorder_level ?? 12),
      unit: String(record.unit ?? 'unité'),
      price: Number(record.retail_price ?? 0),
      wholesalePrice: Number(record.wholesale_price ?? 0),
      purchaseCost: Number(stockRow?.average_cost ?? 0),
      status: statusLabel,
      store,
      storeId,
    }
  }
  if (cle === 'stores') {
    return {
      id,
      name: String(record.name ?? ''),
      manager: String(record.manager_name ?? ''),
      phone: String(record.phone ?? ''),
      location: String(record.location ?? ''),
      address: String(record.address ?? ''),
      code: String(record.code ?? ''),
      invoice_prefix: String(record.invoice_prefix ?? ''),
      invoice_format: String(record.invoice_format ?? 'A4'),
      status: statusLabel,
    }
  }
  if (cle === 'users') {
    const role = String(record.role ?? 'cashier') as ApiUser['role']
    return {
      id,
      name: String(record.full_name ?? ''),
      email: String(record.email ?? ''),
      phone: String(record.phone ?? ''),
      role,
      accountType: roleLabels[role] ?? role,
      profile: roleLabels[role] ?? role,
      status: statusLabel,
      storeIds: Array.isArray(record.store_ids) ? record.store_ids.join(',') : '',
      stores: '',
      permissions: '',
      discountLimit: Number(record.discount_limit_percent ?? 0),
    }
  }
  const base: Record<string, unknown> = { ...record, id, store, status: statusLabel }
  if (cle === 'suppliers') {
    base.contact = String(record.phone ?? '')
    base.purchases = 0
    base.balance = 0
  } else if (cle === 'customers') {
    base.type = record.customer_type === 'wholesale' ? 'Gros' : 'Détail'
    base.creditLimit = Number(record.credit_limit ?? 0)
    base.balance = 0
  } else if (cle === 'sales') {
    base.total = Number(record.total_amount ?? 0)
    base.date = String(record.sold_at ?? '')
  } else if (cle === 'purchases') {
    base.amount = Number(record.total_amount ?? 0)
    base.date = String(record.ordered_at ?? '')
    base.invoiceNumber = String(record.supplier_invoice_number ?? '')
  } else if (cle === 'stock') {
    base.product = String(record.product ?? '')
    base.quantity = Number(record.quantity_delta ?? 0)
    base.date = String(record.occurred_at ?? '')
    base.type = String(record.movement_type ?? '')
  } else if (cle === 'expenses') {
    base.amount = Number(record.amount ?? 0)
    base.date = String(record.occurred_at ?? '')
  } else if (cle === 'payments') {
    base.amount = Number(record.amount ?? 0)
    base.date = String(record.paid_at ?? '')
    base.method = String(record.method ?? '')
  }
  return base as EnregistrementDemo
}

function statutApi(statut: unknown) {
  if (statut === 'Actif' || statut === 'Disponible') return 'active'
  if (statut === 'Inactif') return 'inactive'
  return statut
}

export function FournisseurApplication({ children }: { children: ReactNode }) {
  const [resources, setResources] = useState(emptyResources)
  const [activeStore, setActiveStoreState] = useState('')
  const [currentUser, setCurrentUser] = useState<ApiUser | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [signedIn, setSignedIn] = useState(hasToken)
  const [notices, setNotices] = useState<Notification[]>([])
  const [cashSession, setCashSession] = useState<Record<string, unknown> | null>(null)
  const [cashMovements, setCashMovements] = useState<MouvementCaisse[]>([])

  const notify = useCallback<ValeurContexteApplication['notify']>((title, message, tone = 'info') => {
    setNotices((current) => [...current, { id: Date.now(), title, message, tone }])
  }, [])

  const stores = resources.stores
  const currentAccount = useMemo<EnregistrementDemo>(() => currentUser ? ({
    id: String(currentUser.id),
    name: currentUser.full_name,
    email: currentUser.email,
    accountType: roleLabels[currentUser.role],
    profile: roleLabels[currentUser.role],
    status: currentUser.status === 'active' ? 'Actif' : 'Inactif',
    storeIds: currentUser.store_ids.join(','),
    permissions: '',
  }) : ({
    id: '',
    name: '',
    accountType: '',
    status: 'Inactif',
    storeIds: '',
    permissions: '',
  }), [currentUser])
  const isOwner = currentUser?.role === 'owner'

  const setActiveStore = useCallback((name: string) => {
    if (name === TOUS_MAGASINS && isOwner) {
      setActiveStoreState(name)
      return
    }
    if (stores.some((store) => store.name === name && store.status === 'Actif')) setActiveStoreState(name)
  }, [isOwner, stores])

  const refreshSales = useCallback(async () => {
    if (!hasToken()) return false
    try {
      const [saleRows, storeRows, customerRows, userRows, paymentRows] = await Promise.all([
        apiClient.get<Record<string, unknown>[]>('/sales/'),
        apiClient.get<Record<string, unknown>[]>('/stores/'),
        apiClient.get<Record<string, unknown>[]>('/customers/'),
        apiClient.get<Record<string, unknown>[]>('/users/'),
        apiClient.get<Record<string, unknown>[]>('/payments/'),
      ])
      const storeNames = new Map(storeRows.data.map((store) => [Number(store.id), String(store.name)]))
      const storesForUser = currentUser?.store_ids
      const visibleStoreRows = storeRows.data.filter((store) => (
        store.status === 'active' && (currentUser?.role === 'owner' || !storesForUser?.length || storesForUser.includes(Number(store.id)))
      ))
      const selectedStore = visibleStoreRows.find((store) => store.name === activeStore) ?? visibleStoreRows[0]
      if (!activeStore && selectedStore) setActiveStoreState(String(selectedStore.name))
      const selectedStoreId = activeStore === TOUS_MAGASINS ? null : Number(selectedStore?.id)
      const inScope = (row: Record<string, unknown>) => selectedStoreId === null || !row.store || Number(row.store) === selectedStoreId
      const customerNames = new Map(customerRows.data.map((row) => [Number(row.id), String(row.name)]))
      const sales = saleRows.data.map((row) => ({
        ...formaterEnregistrement('sales', row, storeNames),
        id: String(row.sale_number ?? row.id),
        databaseId: Number(row.id),
        databaseStoreId: Number(row.store),
        customer: customerNames.get(Number(row.customer)) ?? 'Client comptoir',
        seller: String(userRows.data.find((user) => Number(user.id) === Number(row.cashier))?.full_name ?? ''),
        method: paymentMethodLabel(paymentRows.data.find((payment) => Number(payment.sale) === Number(row.id))?.method),
      })).filter(inScope)
      setResources((current) => ({ ...current, sales }))
      return true
    } catch (error) {
      if (axiosIsUnauthorized(error)) {
        sessionStorage.removeItem('stockmanager-auth-token')
        setSignedIn(false)
        setCurrentUser(null)
        setResources(emptyResources())
      }
      return false
    }
  }, [activeStore, currentUser])

  const refresh = useCallback(async () => {
    if (!hasToken()) return false
    try {
      const [storeRows, stockRows, productRows, supplierRows, customerRows, saleRows, purchaseRows, movementRows, transferRows, paymentRows, expenseRows, userRows, activityRows, sessionRows, cashRows] = await Promise.all([
        apiClient.get<Record<string, unknown>[]>('/stores/'),
        apiClient.get<Record<string, unknown>[]>('/store-products/'),
        apiClient.get<Record<string, unknown>[]>('/products/'),
        apiClient.get<Record<string, unknown>[]>('/suppliers/'),
        apiClient.get<Record<string, unknown>[]>('/customers/'),
        apiClient.get<Record<string, unknown>[]>('/sales/'),
        apiClient.get<Record<string, unknown>[]>('/purchases/'),
        apiClient.get<Record<string, unknown>[]>('/stock-movements/'),
        apiClient.get<Record<string, unknown>[]>('/stock-transfers/'),
        apiClient.get<Record<string, unknown>[]>('/payments/'),
        apiClient.get<Record<string, unknown>[]>('/expenses/'),
        apiClient.get<Record<string, unknown>[]>('/users/'),
        apiClient.get<Record<string, unknown>[]>('/activity-logs/'),
        apiClient.get<Record<string, unknown>[]>('/cash-sessions/'),
        apiClient.get<Record<string, unknown>[]>('/cash-movements/'),
      ])
      const storeNames = new Map(storeRows.data.map((store) => [Number(store.id), String(store.name)]))
      const stockData = stockRows.data
      const storesForUser = currentUser?.store_ids as number[] | undefined
      const visibleStoreRows = storeRows.data.filter((store) => (
        store.status === 'active' && (currentUser?.role === 'owner' || !storesForUser?.length || storesForUser.includes(Number(store.id)))
      ))
      const selectedStore = visibleStoreRows.find((store) => store.name === activeStore) ?? visibleStoreRows[0]
      if (!activeStore && selectedStore) setActiveStoreState(String(selectedStore.name))
      const selectedStoreId = activeStore === TOUS_MAGASINS ? null : Number(selectedStore?.id)
      const inScope = (row: Record<string, unknown>) => selectedStoreId === null || !row.store || Number(row.store) === selectedStoreId
      const mappedStores = storeRows.data.map((row) => formaterEnregistrement('stores', row, storeNames))
      const mappedProducts = productRows.data.flatMap((row) => {
        const inventories = stockData.filter((stock) => String(stock.product) === String(row.id) && inScope(stock))
        return inventories.map((inventory) => formaterEnregistrement('products', {
          ...row,
          store: inventory.store,
        }, storeNames, [inventory]))
      })
      const newResources = emptyResources()
      newResources.stores = mappedStores
      newResources.products = mappedProducts
      const productNames = new Map(productRows.data.map((row) => [Number(row.id), String(row.name)]))
      const supplierNames = new Map(supplierRows.data.map((row) => [Number(row.id), String(row.name)]))
      const customerNames = new Map(customerRows.data.map((row) => [Number(row.id), String(row.name)]))
      newResources.stock = movementRows.data
        .filter(inScope)
        .map((row) => ({
          ...formaterEnregistrement('stock', row, storeNames),
          product: productNames.get(Number(row.product)) ?? '',
        }))
      newResources.stock.push(...transferRows.data
        .filter((transfer) => transfer.status === 'in_transit' && (
          selectedStoreId === null || Number(transfer.destination_store) === selectedStoreId
        ))
        .flatMap((transfer) => (Array.isArray(transfer.items) ? transfer.items : [])
          .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
          .map((item) => ({
            id: `TRF-${transfer.id}-${item.id}`,
            databaseTransferId: Number(transfer.id),
            transferItemId: Number(item.id),
            sourceMovementId: Number(transfer.id),
            product: String(item.product_name ?? ''),
            productCode: String(item.product_code ?? ''),
            type: 'Transfert',
            quantity: Number(item.quantity_sent ?? 0),
            store: String(transfer.destination_store_name ?? ''),
            source: String(transfer.source_store_name ?? ''),
            destination: String(transfer.destination_store_name ?? ''),
            reason: String(transfer.reason ?? ''),
            date: String(transfer.shipped_at ?? ''),
            status: 'En transit',
          }))))
      newResources.suppliers = supplierRows.data.map((row) => formaterEnregistrement('suppliers', row, storeNames)).filter(inScope)
      newResources.customers = customerRows.data.map((row) => formaterEnregistrement('customers', row, storeNames)).filter(inScope)
      newResources.sales = saleRows.data.map((row) => ({
        ...formaterEnregistrement('sales', row, storeNames),
        id: String(row.sale_number ?? row.id),
        databaseId: Number(row.id),
        databaseStoreId: Number(row.store),
        customer: customerNames.get(Number(row.customer)) ?? 'Client comptoir',
        seller: String(userRows.data.find((user) => Number(user.id) === Number(row.cashier))?.full_name ?? ''),
        method: paymentMethodLabel(paymentRows.data.find((payment) => Number(payment.sale) === Number(row.id))?.method),
      })).filter(inScope)
      newResources.purchases = purchaseRows.data.map((row) => ({
        ...formaterEnregistrement('purchases', row, storeNames),
        id: String(row.purchase_number ?? row.id),
        supplier: supplierNames.get(Number(row.supplier)) ?? '',
      })).filter(inScope)
      newResources.payments = paymentRows.data.map((row) => ({
        ...formaterEnregistrement('payments', row, storeNames),
        method: paymentMethodLabel(row.method),
        party: customerNames.get(Number(row.customer)) ?? supplierNames.get(Number(row.supplier)) ?? '',
        reference: String(row.reference ?? ''),
        status: row.status === 'confirmed' ? 'Confirmé' : row.status === 'pending' ? 'À vérifier' : String(row.status ?? ''),
      })).filter(inScope)
      newResources.expenses = expenseRows.data.map((row) => formaterEnregistrement('expenses', row, storeNames)).filter(inScope)
      newResources.users = userRows.data.map((row) => formaterEnregistrement('users', row, storeNames))
      newResources.activity = activityRows.data.map((row) => formaterEnregistrement('activity', row, storeNames)).filter(inScope)
      const salesInScope = saleRows.data.filter(inScope)
      const paymentsInScope = paymentRows.data.filter(inScope)
      newResources.receivables = salesInScope
        .filter((sale) => sale.credit_status === 'open' || sale.credit_status === 'disputed')
        .map((sale) => {
          const paid = paymentsInScope
            .filter((payment) => payment.status === 'confirmed' && Number(payment.sale) === Number(sale.id))
            .reduce((sum, payment) => sum + Number(payment.amount), 0)
          return {
            id: String(sale.sale_number ?? sale.id),
            customer: customerNames.get(Number(sale.customer)) ?? '',
            dueDate: String(sale.due_at ?? ''),
            amount: Number(sale.total_amount ?? 0),
            paid,
            status: paid >= Number(sale.total_amount ?? 0) ? 'Réglée' : 'En cours',
            store: storeNames.get(Number(sale.store)) ?? '',
          }
        })
        .filter((receivable) => receivable.paid < receivable.amount)
      newResources.customers = newResources.customers.map((customer) => ({
        ...customer,
        balance: newResources.receivables
          .filter((receivable) => receivable.customer === customer.name)
          .reduce((sum, receivable) => sum + Number(receivable.amount) - Number(receivable.paid), 0),
      }))
      const openSession = sessionRows.data.find((row) => row.status === 'open' && Number(row.store) === selectedStoreId) ?? null
      setCashSession(openSession)
      setCashMovements(cashRows.data.filter((row) => !openSession || Number((row.cash_session as Record<string, unknown>)?.id ?? row.cash_session) === Number(openSession.id)).map((row) => ({
        id: String(row.id),
        type: row.movement_type === 'in' ? 'Entrée' : 'Sortie',
        amount: Number(row.amount),
        reason: String(row.reason),
        time: String(row.occurred_at),
      })))
      setResources(newResources)
      return true
    } catch (error) {
      if (axiosIsUnauthorized(error)) {
        sessionStorage.removeItem('stockmanager-auth-token')
        setSignedIn(false)
        setCurrentUser(null)
        setResources(emptyResources())
        return false
      }
      const salesUpdated = await refreshSales()
      notify(
        salesUpdated ? 'Actualisation partielle' : 'Erreur de chargement',
        salesUpdated
          ? 'Les ventes sont à jour, mais certaines autres données n’ont pas pu être actualisées.'
          : 'Impossible de charger les données du serveur. Vérifiez que le backend Django fonctionne.',
        salesUpdated ? 'warning' : 'error',
      )
      return false
    }
  }, [activeStore, currentUser, notify, refreshSales])

  const refreshSalesData = useCallback(async () => {
    const success = await refreshSales()
    notify(
      success ? 'Ventes actualisées' : 'Actualisation impossible',
      success ? 'L’historique des ventes et les indicateurs sont à jour.' : 'Impossible d’actualiser les ventes. Réessayez dans quelques instants.',
      success ? 'success' : 'error',
    )
    return success
  }, [notify, refreshSales])

  useEffect(() => {
    if (!signedIn) return
    let active = true
    apiClient.get<ApiUser>('/auth/me/').then(({ data }) => {
      if (active) setCurrentUser(data)
    }).catch(() => {
      sessionStorage.removeItem('stockmanager-auth-token')
      if (active) setSignedIn(false)
    })
    return () => { active = false }
  }, [signedIn])

  useEffect(() => {
    if (!signedIn || !currentUser) return
    let active = true
    void Promise.resolve().then(() => {
      if (active) return refresh()
      return undefined
    })
    return () => { active = false }
  }, [signedIn, currentUser, refresh, activeStore])

  useEffect(() => {
    if (!signedIn || !currentUser) return
    const actualiserSiVisible = () => {
      if (!document.hidden) void refresh()
    }
    const intervalle = window.setInterval(actualiserSiVisible, 60_000)
    window.addEventListener('focus', actualiserSiVisible)
    document.addEventListener('visibilitychange', actualiserSiVisible)
    return () => {
      window.clearInterval(intervalle)
      window.removeEventListener('focus', actualiserSiVisible)
      document.removeEventListener('visibilitychange', actualiserSiVisible)
    }
  }, [signedIn, currentUser, refresh])

  const callRefresh = useCallback(async (promise: Promise<unknown>) => {
    try {
      await promise
      await refresh()
    } catch {
      notify('Enregistrement impossible', 'Le serveur a refusé cette opération. Vérifiez les champs et vos droits.', 'error')
    }
  }, [notify, refresh])

  const addRecord = useCallback<ValeurContexteApplication['addRecord']>((key, record) => {
    if (key === 'stock') {
      const storeName = String(record.store ?? record.magasin ?? activeStore)
      const product = resources.products.find((item) => item.name === record.product && item.store === storeName)
      const store = stores.find((item) => item.name === storeName)
      if (!product || !store || !currentUser || Number(record.quantity) === 0) {
        notify('Mouvement impossible', 'Produit, magasin ou quantité invalide.', 'error')
        return
      }
      const typeMap: Record<string, string> = {
        Entrée: 'receipt',
        Réception: 'receipt',
        Sortie: 'adjustment',
        Ajustement: 'adjustment',
        Casse: 'damage',
        Péremption: 'expiry',
        Retour: 'return',
        Transfert: 'adjustment',
        Inventaire: 'adjustment',
      }
      const type = typeMap[String(record.type)] ?? 'adjustment'
      void callRefresh(apiClient.post('/stock-movements/record/', {
        store: Number(store.id),
        product: Number(product.id),
        movement_type: type,
        quantity_delta: Number(record.quantity),
        unit_cost: Number(product.purchaseCost ?? 0),
        reason: String(record.reason ?? record.type ?? 'Mouvement de stock'),
        occurred_at: new Date().toISOString(),
        created_by: currentUser.id,
      }))
      return
    }
    if (key === 'expenses') {
      const storeName = String(record.store ?? activeStore)
      const store = stores.find((item) => item.name === storeName)
      if (!store) {
        notify('Dépense impossible', 'Sélectionnez un magasin enregistré.', 'error')
        return
      }
      const expensePayload = {
        store: Number(store.id),
        category: String(record.category ?? ''),
        description: String(record.description ?? ''),
        amount: Number(record.amount ?? 0),
        method: paymentMethodCode(String(record.method ?? '')),
        status: String(record.status ?? ''),
        occurred_at: record.date ? new Date(String(record.date)).toISOString() : new Date().toISOString(),
      }
      void callRefresh(apiClient.post('/expenses/record/', expensePayload))
      return
    }
    if (key === 'payments') {
      const sale = resources.sales.find((item) => item.id === String(record.sale ?? ''))
      if (!sale || !currentUser) {
        notify('Paiement impossible', 'Associez le paiement à une vente à crédit existante.', 'error')
        return
      }
      void callRefresh(apiClient.post('/payments/record/', {
        store: Number(sale.databaseStoreId),
        sale: sale.id,
        amount: Number(record.amount ?? 0),
        method: paymentMethodCode(String(record.method ?? '')),
        reference: String(record.reference ?? ''),
        status: String(record.status ?? ''),
      }))
      return
    }
    if (key === 'activity') {
      void callRefresh(apiClient.post('/activity-logs/', {
        store: stores.find((item) => item.name === String(record.store ?? activeStore))?.id ?? null,
        actor_user: currentUser?.id ?? null,
        action: String(record.action ?? ''),
        entity_type: 'business_operation',
        entity_id: String(record.id ?? ''),
        summary: String(record.detail ?? record.action ?? ''),
      }))
      return
    }
    const endpoint = resourceEndpoints[key]
    if (!endpoint) {
      notify('Fonction non disponible', 'Cette ressource n’a pas encore de point d’accès serveur.', 'error')
      return
    }
    const payload = mapPayload(key, record, stores, activeStore)
    void callRefresh(apiClient.post(endpoint, withProductImage(payload)))
  }, [activeStore, callRefresh, currentUser, notify, resources.products, resources.sales, stores])

  const updateRecord = useCallback<ValeurContexteApplication['updateRecord']>((key, record) => {
    if (key === 'receivables') {
      const sale = resources.sales.find((item) => item.id === record.id)
      if (!sale) {
        notify('Créance introuvable', 'La vente associée à cette créance est absente des données chargées.', 'error')
        return
      }
      const creditStatus = record.status === 'Litige'
        ? 'disputed'
        : record.status === 'Abandonnée'
          ? 'written_off'
          : record.status === 'Réglée'
            ? 'none'
            : 'open'
      void callRefresh(apiClient.patch(`/sales/${sale.databaseId}/`, {
        credit_status: creditStatus,
        writeoff_reason: record.writeoffReason ?? null,
      }))
      return
    }
    const endpoint = resourceEndpoints[key]
    if (!endpoint) {
      notify('Fonction non disponible', 'Cette ressource ne peut pas être modifiée depuis le serveur.', 'error')
      return
    }
    const payload = key === 'payments'
      ? {
          status: record.status === 'Confirmé' ? 'confirmed' : record.status === 'À vérifier' ? 'pending' : record.status,
          verified_by: record.status === 'Confirmé' ? currentUser?.id : null,
          verified_at: record.status === 'Confirmé' ? new Date().toISOString() : null,
        }
      : mapPayload(key, record, stores, activeStore)
    if (key === 'products') {
      delete payload.initial_stock
      delete payload.reorder_level
      delete payload.average_cost
      delete payload.store
    }
    void callRefresh(apiClient.patch(`${endpoint}${record.id}/`, withProductImage(payload)))
  }, [activeStore, callRefresh, currentUser, notify, resources.sales, stores])

  const signIn = useCallback(async (email: string, password: string) => {
    try {
      const user = await connecter(email, password)
      setCurrentUser(user)
      setSignedIn(true)
      notify('Connexion réussie', `Bienvenue ${user.full_name}.`, 'success')
    } catch {
      notify('Connexion impossible', 'Vérifiez votre adresse e-mail et votre mot de passe.', 'error')
    }
  }, [notify])

  const signOut = useCallback(async () => {
    try {
      await deconnecter()
    } catch {
      notify('Déconnexion du serveur impossible', 'La session locale a été fermée, mais le serveur n’a pas confirmé la déconnexion.', 'error')
    } finally {
      setCurrentUser(null)
      setSignedIn(false)
      setActiveStoreState('')
      setResources(emptyResources())
    }
  }, [notify])

  const hasPermission = useCallback<ValeurContexteApplication['hasPermission']>((permission) => {
    if (!currentUser) return false
    if (currentUser.role === 'owner') return true
    const requested = Array.isArray(permission) ? permission : [permission]
    return requested.some((item) => permissionRoles[item]?.includes(currentUser.role))
  }, [currentUser])

  const selectedStoreId = Number(stores.find((store) => store.name === activeStore)?.id)
  const startCashSession = useCallback<ValeurContexteApplication['startCashSession']>((openingAmount) => {
    if (!selectedStoreId) return
    void callRefresh(apiClient.post('/cash-sessions/open/', { store: selectedStoreId, opening_amount: openingAmount }))
  }, [callRefresh, selectedStoreId])
  const closeCashSession = useCallback<ValeurContexteApplication['closeCashSession']>((countedAmount, expectedAmount) => {
    if (!cashSession?.id) return
    void callRefresh(apiClient.post(`/cash-sessions/${cashSession.id}/close/`, {
      counted_amount: countedAmount,
      expected_amount: expectedAmount,
    }))
  }, [callRefresh, cashSession])
  const addCashMovement = useCallback<ValeurContexteApplication['addCashMovement']>((movement) => {
    if (!cashSession?.id || !currentUser) return
    void callRefresh(apiClient.post('/cash-movements/', {
      cash_session: cashSession.id,
      movement_type: movement.type === 'Entrée' ? 'in' : 'out',
      amount: movement.amount,
      reason: movement.reason,
      created_by: currentUser.id,
      occurred_at: new Date().toISOString(),
    }))
  }, [callRefresh, cashSession, currentUser])
  const adjustStoreProductStock = useCallback<ValeurContexteApplication['adjustStoreProductStock']>((store, code, delta) => {
    const product = resources.products.find((item) => item.code === code && item.store === store)
    const storeId = Number(stores.find((item) => item.name === store)?.id)
    if (!product || !storeId || !currentUser || delta === 0) return false
    const type = delta > 0 ? 'receipt' : 'adjustment'
    void callRefresh(apiClient.post('/stock-movements/record/', {
      store: storeId,
      product: Number(product.id),
      movement_type: type,
      quantity_delta: delta,
      unit_cost: product.purchaseCost ?? 0,
      reason: 'Ajustement de stock',
      occurred_at: new Date().toISOString(),
      created_by: currentUser.id,
    }))
    return true
  }, [callRefresh, currentUser, resources.products, stores])

  const dismissNotice = useCallback((id: number) => {
    setNotices((current) => current.filter((notice) => notice.id !== id))
  }, [])

  const value = useMemo<ValeurContexteApplication>(() => ({
    resources,
    companyResources: resources,
    openCashSessionCount: cashSession ? 1 : 0,
    openCashStores: cashSession ? [activeStore] : [],
    activeStore,
    setActiveStore,
    currentAccount,
    isOwner: Boolean(isOwner),
    hasPermission,
    sidebarOpen,
    setSidebarOpen,
    signedIn,
    signIn,
    signOut,
    notices,
    notify,
    dismissNotice,
    addRecord,
    updateRecord,
    adjustStoreProductStock,
    cashSessionOpen: cashSession?.status === 'open',
    cashOpeningAmount: Number(cashSession?.opening_amount ?? 0),
    cashMovements,
    startCashSession,
    closeCashSession,
    addCashMovement,
    refreshData: refresh,
    refreshSalesData,
  }), [
    resources, cashSession, activeStore, setActiveStore, currentAccount, isOwner, hasPermission,
    notify, sidebarOpen, signedIn, signIn, signOut, notices, dismissNotice, addRecord, updateRecord,
    adjustStoreProductStock, cashMovements, startCashSession, closeCashSession, addCashMovement, refresh,
    refreshSalesData,
  ])

  return <ContexteApplication.Provider value={value}>{children}</ContexteApplication.Provider>
}

function axiosIsUnauthorized(error: unknown) {
  return typeof error === 'object' && error !== null && 'response' in error &&
    typeof error.response === 'object' && error.response !== null && 'status' in error.response &&
    error.response.status === 401
}

function mapPayload(key: CleRessource, record: EnregistrementDemo, stores: EnregistrementDemo[], activeStore: string): Record<string, unknown> {
  const store = stores.find((item) => item.name === (record.store ?? activeStore))
  const common = { ...record }
  delete common.id
  delete common.statusLabel
  if (key === 'products') {
    return {
      code: record.code,
      auto_generate_code: record.auto_generate_code ?? false,
      barcode: record.barcode || null,
      name: record.name,
      image: record.image instanceof File ? record.image : undefined,
      category: undefined,
      category_label: record.category ?? '',
      unit: record.unit,
      retail_price: record.price ?? record.retail_price ?? 0,
      wholesale_price: record.wholesalePrice ?? null,
      status: statutApi(record.status),
      store: store?.id,
      initial_stock: record.stock ?? 0,
      reorder_level: record.reorderLevel ?? 12,
      average_cost: record.purchaseCost ?? 0,
    }
  }
  if (key === 'stores') {
    return {
      ...common,
      manager_name: record.manager ?? record.manager_name ?? '',
      location: record.location ?? '',
      status: statutApi(record.status),
    }
  }
  if (key === 'users') {
    return {
      email: record.email,
      full_name: record.name ?? record.full_name,
      phone: record.phone ?? '',
      role: record.role ?? roleFromLabel(String(record.profile ?? record.accountType)),
      status: statutApi(record.status),
      discount_limit_percent: record.discountLimit ?? 5,
      password: record.password,
      store_ids: String(record.storeIds ?? '').split(',').filter(Boolean).map(Number),
    }
  }
  if (key === 'customers') {
    return {
      name: record.name,
      customer_type: record.type === 'Gros' ? 'wholesale' : 'retail',
      phone: record.phone ?? '',
      email: record.email ?? '',
      credit_limit: record.creditLimit ?? 0,
      status: statutApi(record.status),
    }
  }
  if (key === 'suppliers') return { name: record.name, phone: record.contact ?? record.phone, email: record.email ?? '', status: statutApi(record.status) }
  if (key === 'expenses') return { ...common, store: store?.id }
  return { ...common, ...(store ? { store: store.id } : {}) }
}

function withProductImage(payload: Record<string, unknown>) {
  if (!(payload.image instanceof File)) return payload
  const formData = new FormData()
  for (const [key, value] of Object.entries(payload)) {
    if (value !== undefined && value !== null) {
      formData.append(key, value instanceof File ? value : String(value))
    }
  }
  return formData
}

function paymentMethodCode(method: string) {
  const methods: Record<string, string> = {
    'Espèces': 'cash',
    MVola: 'mvola',
    'Orange Money': 'orange_money',
    'Airtel Money': 'airtel_money',
    Virement: 'bank_transfer',
    Chèque: 'cheque',
    'Carte bancaire': 'card',
  }
  return methods[method] ?? method
}

function roleFromLabel(label: string): ApiUser['role'] {
  if (label === 'Propriétaire') return 'owner'
  if (label === 'Responsable' || label === 'Manager') return 'manager'
  if (label === 'Magasinier') return 'storekeeper'
  if (label === 'Comptable') return 'accountant'
  return 'cashier'
}
