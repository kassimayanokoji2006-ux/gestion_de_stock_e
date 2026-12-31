import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { ValeurContexteApplication, Notification } from './magasinContexte'
import { ContexteApplication } from './magasinContexte'
import type { EnregistrementDemo, CleRessource } from '../types'
import { apiClient, connecter, deconnecter, hasToken, type ApiUser } from '../services/api'
import {
  mapperMouvementCaisse,
  mapperSessionCaisse,
  estSessionDuJour,
  type MouvementCaissePersistant,
  type SessionCaisse,
  type TypeMouvementCaisse,
} from '../services/caisse'
import { permissionCodes } from '../services/permissions'
import { TOUS_MAGASINS } from '../donnees/donneesDemo'
import { messageErreurApi } from '../utilitaires/messageErreurApi'

const resourceEndpoints: Partial<Record<CleRessource, string>> = {
  products: '/products/',
  categories: '/product-categories/',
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
  categories: [],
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
  custom: 'Personnalisé',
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
  if (cle === 'categories') {
    return {
      id,
      name: String(record.name ?? ''),
      status: statusLabel,
      productCount: Number(record.product_count ?? 0),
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
      permissions: Array.isArray(record.permissions) ? record.permissions.join(',') : '',
      discountLimit: Number(record.discount_limit_percent ?? 0),
    }
  }
  if (cle === 'notifications') {
    const statut = !record.is_active ? 'Résolue' : record.is_read ? 'Lue' : 'Non lue'
    return {
      id,
      store: String(record.store_name ?? store),
      title: String(record.title ?? ''),
      detail: String(record.detail ?? ''),
      alertType: String(record.alert_type ?? ''),
      date: String(record.created_at ?? ''),
      status: statut,
      isRead: Boolean(record.is_read),
      isActive: Boolean(record.is_active),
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
    if (Array.isArray(record.items)) {
      base.items = JSON.stringify(record.items.flatMap((item) => {
        if (typeof item !== 'object' || item === null) return []
        const line = item as Record<string, unknown>
        return [{
          id: String(line.product ?? line.id ?? ''),
          name: String(line.product_name_snapshot ?? ''),
          unit: String(line.unit_snapshot ?? ''),
          price: Number(line.unit_price ?? 0),
          quantity: Number(line.quantity ?? 0),
        }]
      }))
    }
    base.status = record.status === 'completed'
      ? 'Payée'
      : record.status === 'cancelled' || record.status === 'voided'
        ? 'Annulée'
        : record.status === 'refunded'
          ? 'Remboursée'
        : String(record.status ?? 'En attente')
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
    base.id = String(record.expense_number ?? record.id)
    base.amount = Number(record.amount ?? 0)
    base.date = String(record.occurred_at ?? '')
    base.category = String(record.category_name ?? record.category ?? '')
    base.method = paymentMethodLabel(record.payment_method)
    base.status = record.status === 'pending'
      ? 'En attente'
      : record.status === 'paid' || record.status === 'approved'
        ? 'Validée'
        : String(record.status ?? '')
  } else if (cle === 'payments') {
    base.amount = Number(record.amount ?? 0)
    base.date = String(record.paid_at ?? '')
    base.method = String(record.method ?? '')
  }
  return base as EnregistrementDemo
}

function formaterAchat(record: Record<string, unknown>, storeNames: Map<number, string>, supplierNames: Map<number, string>): EnregistrementDemo {
  return {
    ...formaterEnregistrement('purchases', record, storeNames),
    id: String(record.purchase_number ?? record.id),
    supplier: supplierNames.get(Number(record.supplier)) ?? '',
  }
}

function statutApi(statut: unknown) {
  if (statut === 'Actif' || statut === 'Disponible') return 'active'
  if (statut === 'Inactif') return 'inactive'
  return statut
}

function utilisateurAutorise(user: ApiUser | null, ...codes: string[]) {
  return Boolean(user && (user.role === 'owner' || codes.some((code) => user.permissions.includes(code))))
}

function requeteMagasinActif(stores: EnregistrementDemo[], activeStore: string, user: ApiUser | null) {
  if (!user || (user.role === 'owner' && activeStore === TOUS_MAGASINS)) return undefined
  const assigned = new Set(user.store_ids)
  const available = stores.filter((store) => (
    store.status === 'Actif' && (user.role === 'owner' || assigned.has(Number(store.id)))
  ))
  const selected = available.find((store) => store.name === activeStore) ?? available[0]
  return selected ? { params: { store: String(selected.id) } } : undefined
}

export function FournisseurApplication({ children }: { children: ReactNode }) {
  const [resources, setResources] = useState(emptyResources)
  const refreshSequence = useRef(0)
  const [activeStore, setActiveStoreState] = useState('')
  const [currentUser, setCurrentUser] = useState<ApiUser | null>(null)
  const [companyName, setCompanyNameState] = useState('StockManager')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [signedIn, setSignedIn] = useState(hasToken)
  const [notices, setNotices] = useState<Notification[]>([])
  const nextNoticeId = useRef(0)
  const [notificationsError, setNotificationsError] = useState(false)
  const [notificationsLoading, setNotificationsLoading] = useState(false)
  const [cashData, setCashData] = useState<{ sessions: SessionCaisse[]; movements: MouvementCaissePersistant[] }>({
    sessions: [],
    movements: [],
  })
  const cashSessions = cashData.sessions
  const cashMovements = cashData.movements
  const cashSession = cashSessions.find((session) => session.status === 'open' && session.store === activeStore) ?? null
  const cashSessionNeedsClosing = Boolean(cashSession && !estSessionDuJour(cashSession))

  const notify = useCallback<ValeurContexteApplication['notify']>((title, message, tone = 'info') => {
    nextNoticeId.current += 1
    setNotices((current) => [
      ...current.slice(-4),
      { id: nextNoticeId.current, title, message, tone },
    ])
  }, [])
  const setCompanyName = useCallback((name: string) => {
    setCompanyNameState(name.trim() || 'StockManager')
  }, [])

  const stores = resources.stores
  const storesRef = useRef(stores)
  useEffect(() => {
    storesRef.current = stores
  }, [stores])
  const currentAccount = useMemo<EnregistrementDemo>(() => currentUser ? ({
    id: String(currentUser.id),
    name: currentUser.full_name,
    email: currentUser.email,
    accountType: roleLabels[currentUser.role],
    profile: roleLabels[currentUser.role],
    status: currentUser.status === 'active' ? 'Actif' : 'Inactif',
    storeIds: currentUser.store_ids.join(','),
    permissions: currentUser.permissions.join(','),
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
      const storeRequest = requeteMagasinActif(storesRef.current, activeStore, currentUser)
      const [saleRows, storeRows, customerRows, userRows, paymentRows] = await Promise.all([
        utilisateurAutorise(currentUser, 'sales_view', 'sales_history', 'reports_sales_view', 'reports_view')
          ? apiClient.get<Record<string, unknown>[]>(currentUser?.permissions.includes('sales_history') ? '/sales/history/' : '/sales/', storeRequest)
          : Promise.resolve({ data: [] }),
        apiClient.get<Record<string, unknown>[]>('/stores/'),
        utilisateurAutorise(currentUser, 'customers_view', 'customers_create', 'sales_create', 'reports_view') ? apiClient.get<Record<string, unknown>[]>('/customers/') : Promise.resolve({ data: [] }),
        utilisateurAutorise(currentUser, 'users_view', 'users_manage') ? apiClient.get<Record<string, unknown>[]>('/users/') : Promise.resolve({ data: [] }),
        utilisateurAutorise(currentUser, 'sales_view', 'sales_history', 'reports_view', 'customers_view', 'payments_view', 'purchases_view', 'expenses_view') ? apiClient.get<Record<string, unknown>[]>('/payments/', storeRequest) : Promise.resolve({ data: [] }),
      ])
      const storeNames = new Map(storeRows.data.map((store) => [Number(store.id), String(store.name)]))
      const storesForUser = currentUser?.store_ids
      const visibleStoreRows = storeRows.data.filter((store) => (
        store.status === 'active' && (currentUser?.role === 'owner' || Boolean(storesForUser?.includes(Number(store.id))))
      ))
      const selectedStore = visibleStoreRows.find((store) => store.name === activeStore) ?? visibleStoreRows[0]
      if (!activeStore && selectedStore) setActiveStoreState(String(selectedStore.name))
      const selectedStoreId = activeStore === TOUS_MAGASINS ? null : Number(selectedStore?.id)
      const inScope = (row: Record<string, unknown>) => selectedStoreId === null || !row.store || Number(row.store) === selectedStoreId
      const customerNames = new Map(customerRows.data.map((row) => [Number(row.id), String(row.name)]))
      const sales = saleRows.data.filter(inScope).map((row) => ({
        ...formaterEnregistrement('sales', row, storeNames),
        id: String(row.sale_number ?? row.id),
        databaseId: Number(row.id),
        databaseStoreId: Number(row.store),
        customer: customerNames.get(Number(row.customer)) ?? 'Client comptoir',
        seller: String(userRows.data.find((user) => Number(user.id) === Number(row.cashier))?.full_name ?? ''),
        method: paymentMethodLabel(paymentRows.data.find((payment) => Number(payment.sale) === Number(row.id))?.method),
        cashSessionId: String(row.cash_session ?? ''),
      }))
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
    const sequence = ++refreshSequence.current
    try {
      const storeRequest = requeteMagasinActif(storesRef.current, activeStore, currentUser)
      const [storeRows, stockRows, productRows, categoryRows, supplierRows, customerRows, saleRows, purchaseRows, movementRows, transferRows, paymentRows, expenseRows, userRows, activityRows, cashSessionRows, cashMovementRows] = await Promise.all([
        apiClient.get<Record<string, unknown>[]>('/stores/'),
        utilisateurAutorise(currentUser, 'stock_view', 'sales_view', 'sales_create', 'products_view', 'products_manage') ? apiClient.get<Record<string, unknown>[]>('/store-products/', storeRequest) : Promise.resolve({ data: [] }),
        utilisateurAutorise(currentUser, 'products_view', 'sales_view', 'sales_create', 'products_manage') ? apiClient.get<Record<string, unknown>[]>('/products/') : Promise.resolve({ data: [] }),
        utilisateurAutorise(currentUser, 'products_view', 'products_create', 'sales_view', 'sales_create', 'products_manage', 'categories_manage') ? apiClient.get<Record<string, unknown>[]>('/product-categories/') : Promise.resolve({ data: [] }),
        utilisateurAutorise(currentUser, 'suppliers_view', 'purchases_view', 'purchases_manage') ? apiClient.get<Record<string, unknown>[]>('/suppliers/') : Promise.resolve({ data: [] }),
        utilisateurAutorise(currentUser, 'customers_view', 'customers_create', 'sales_create', 'reports_view') ? apiClient.get<Record<string, unknown>[]>('/customers/') : Promise.resolve({ data: [] }),
        utilisateurAutorise(currentUser, 'sales_view', 'sales_history', 'reports_sales_view', 'reports_view')
          ? apiClient.get<Record<string, unknown>[]>(currentUser?.permissions.includes('sales_history') ? '/sales/history/' : '/sales/', storeRequest)
          : Promise.resolve({ data: [] }),
        utilisateurAutorise(currentUser, 'purchases_view', 'purchases_history', 'purchases_manage') ? apiClient.get<Record<string, unknown>[]>('/purchases/', storeRequest) : Promise.resolve({ data: [] }),
        utilisateurAutorise(currentUser, 'stock_view', 'stock_movements_view', 'reports_stock_view', 'reports_view') ? apiClient.get<Record<string, unknown>[]>('/stock-movements/', storeRequest) : Promise.resolve({ data: [] }),
        utilisateurAutorise(currentUser, 'stock_adjust', 'inventory_validate', 'stock_manage') ? apiClient.get<Record<string, unknown>[]>('/stock-transfers/', storeRequest) : Promise.resolve({ data: [] }),
        utilisateurAutorise(currentUser, 'sales_view', 'sales_history', 'reports_view', 'customers_view', 'payments_view', 'purchases_view', 'expenses_view') ? apiClient.get<Record<string, unknown>[]>('/payments/', storeRequest) : Promise.resolve({ data: [] }),
        utilisateurAutorise(currentUser, 'expenses_view', 'expenses_manage') ? apiClient.get<Record<string, unknown>[]>('/expenses/', storeRequest) : Promise.resolve({ data: [] }),
        utilisateurAutorise(currentUser, 'users_view', 'users_manage') ? apiClient.get<Record<string, unknown>[]>('/users/', storeRequest) : Promise.resolve({ data: [] }),
        utilisateurAutorise(currentUser, 'reports_view') ? apiClient.get<Record<string, unknown>[]>('/activity-logs/', storeRequest) : Promise.resolve({ data: [] }),
        utilisateurAutorise(currentUser, 'cash_own_view', 'cash_other_view', 'cash_open', 'sales_create', 'cash_manage') ? apiClient.get<Record<string, unknown>[]>('/cash-sessions/', storeRequest) : Promise.resolve({ data: [] }),
        utilisateurAutorise(currentUser, 'cash_own_view', 'cash_other_view', 'cash_manage') ? apiClient.get<Record<string, unknown>[]>('/cash-movements/', storeRequest) : Promise.resolve({ data: [] }),
      ])
      if (sequence !== refreshSequence.current) return true
      const storeNames = new Map(storeRows.data.map((store) => [Number(store.id), String(store.name)]))
      const cashSessions = cashSessionRows.data.map((row) => mapperSessionCaisse(row, storeNames))
      const cashMovements = cashMovementRows.data.map((row) => mapperMouvementCaisse(row))
      setCashData({ sessions: cashSessions, movements: cashMovements })
      const stockData = stockRows.data
      const storesForUser = currentUser?.store_ids as number[] | undefined
      const visibleStoreRows = storeRows.data.filter((store) => (
        store.status === 'active' && (currentUser?.role === 'owner' || Boolean(storesForUser?.includes(Number(store.id))))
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
      newResources.categories = categoryRows.data.map((row) => formaterEnregistrement('categories', {
        ...row,
        product_count: productRows.data.filter((product) => Number(product.category) === Number(row.id)).length,
      }, storeNames))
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
          selectedStoreId === null || Number(transfer.source_store) === selectedStoreId || Number(transfer.destination_store) === selectedStoreId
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
      newResources.suppliers = supplierRows.data.filter(inScope).map((row) => formaterEnregistrement('suppliers', row, storeNames))
      newResources.customers = customerRows.data.filter(inScope).map((row) => formaterEnregistrement('customers', row, storeNames))
      newResources.sales = saleRows.data.filter(inScope).map((row) => ({
        ...formaterEnregistrement('sales', row, storeNames),
        id: String(row.sale_number ?? row.id),
        databaseId: Number(row.id),
        databaseStoreId: Number(row.store),
        customer: customerNames.get(Number(row.customer)) ?? 'Client comptoir',
        seller: String(userRows.data.find((user) => Number(user.id) === Number(row.cashier))?.full_name ?? ''),
        method: paymentMethodLabel(paymentRows.data.find((payment) => Number(payment.sale) === Number(row.id))?.method),
        cashSessionId: String(row.cash_session ?? ''),
      }))
      newResources.purchases = purchaseRows.data.filter(inScope).map((row) => formaterAchat(row, storeNames, supplierNames))
      newResources.payments = paymentRows.data.filter(inScope).map((row) => ({
        ...formaterEnregistrement('payments', row, storeNames),
        method: paymentMethodLabel(row.method),
        party: customerNames.get(Number(row.customer)) ?? supplierNames.get(Number(row.supplier)) ?? '',
        reference: String(row.reference ?? ''),
        status: row.status === 'confirmed' ? 'Confirmé' : row.status === 'pending' ? 'À vérifier' : String(row.status ?? ''),
      }))
      newResources.expenses = expenseRows.data.filter(inScope).map((row) => formaterEnregistrement('expenses', row, storeNames))
      newResources.users = userRows.data.map((row) => formaterEnregistrement('users', row, storeNames))
      newResources.activity = activityRows.data.filter(inScope).map((row) => formaterEnregistrement('activity', row, storeNames))
      setNotificationsLoading(true)
      try {
        const notificationRows = await apiClient.get<Record<string, unknown>[]>('/notifications/', storeRequest)
        newResources.notifications = notificationRows.data.map((row) => formaterEnregistrement('notifications', row, storeNames))
        setNotificationsError(false)
      } catch {
        setNotificationsError(true)
      } finally {
        setNotificationsLoading(false)
      }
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
      setResources(newResources)
      return true
    } catch (error) {
      if (sequence !== refreshSequence.current) return false
      setNotificationsLoading(false)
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
        salesUpdated ? 'info' : 'error',
      )
      return false
    }
  }, [activeStore, currentUser, notify, refreshSales])

  const refreshSalesData = useCallback(async (silent = false) => {
    const success = await refreshSales()
    if (!silent) {
      notify(
        success ? 'Ventes actualisées' : 'Actualisation impossible',
        success ? 'L’historique des ventes et les indicateurs sont à jour.' : 'Impossible d’actualiser les ventes. Réessayez dans quelques instants.',
        success ? 'success' : 'error',
      )
    }
    return success
  }, [notify, refreshSales])

  useEffect(() => {
    if (!signedIn) return
    let active = true
    apiClient.get<ApiUser>('/auth/me/').then(({ data }) => {
      if (active) {
        setCurrentUser(data)
        setCompanyName(data.company_name)
      }
    }).catch(() => {
      sessionStorage.removeItem('stockmanager-auth-token')
      if (active) setSignedIn(false)
    })
    return () => { active = false }
  }, [setCompanyName, signedIn])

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
    } catch (error) {
      notify('Enregistrement impossible', messageErreurApi(error, 'Le serveur a refusé cette opération. Vérifiez les champs et vos droits.'), 'error')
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

  const addReceivedPurchase = useCallback<ValeurContexteApplication['addReceivedPurchase']>((purchase) => {
    const storeNames = new Map(stores.map((store) => [Number(store.id), String(store.name)]))
    const supplierNames = new Map(resources.suppliers.map((supplier) => [Number(supplier.id), String(supplier.name)]))
    const receivedPurchase = formaterAchat(purchase, storeNames, supplierNames)
    refreshSequence.current += 1
    setResources((current) => ({
      ...current,
      purchases: [receivedPurchase, ...current.purchases.filter((item) => item.id !== receivedPurchase.id)],
    }))
  }, [resources.suppliers, stores])

  const updateRecord = useCallback<ValeurContexteApplication['updateRecord']>((key, record) => {
    if (key === 'notifications') {
      void callRefresh(apiClient.patch(`/notifications/${record.id}/`, { is_read: Boolean(record.isRead) }))
      return
    }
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
      const existing = resources.products.find((product) => product.id === record.id)
      if (existing) {
        const valuesExistants: Record<string, unknown> = {
          code: existing.code,
          barcode: existing.barcode || null,
          name: existing.name,
          category_label: existing.category ?? '',
          unit: existing.unit,
          retail_price: existing.price,
          wholesale_price: existing.wholesalePrice ?? 0,
          status: statutApi(existing.status),
        }
        for (const [field, precedent] of Object.entries(valuesExistants)) {
          if (String(payload[field] ?? '') === String(precedent ?? '')) delete payload[field]
        }
      }
      delete payload.initial_stock
      delete payload.reorder_level
      delete payload.average_cost
      delete payload.store
    }
    const requestBody = withProductImage(payload)
    void callRefresh(apiClient.patch(`${endpoint}${record.id}/`, requestBody, {
      // Product images can take longer to upload over a slower connection.
      timeout: requestBody instanceof FormData ? 60000 : undefined,
    }))
  }, [activeStore, callRefresh, currentUser, notify, resources.products, resources.sales, stores])

  const deleteRecord = useCallback<ValeurContexteApplication['deleteRecord']>(async (key, record) => {
    const endpoint = resourceEndpoints[key]
    if (!endpoint) {
      notify('Suppression impossible', 'Cette ressource ne peut pas être supprimée depuis le serveur.', 'error')
      return
    }
    try {
      await apiClient.delete(`${endpoint}${record.id}/`)
      if (key === 'stores' && currentUser?.role === 'owner' && activeStore === String(record.name)) {
        setActiveStore(TOUS_MAGASINS)
      }
      await refresh()
      if (key === 'stores') {
        notify('Magasin archivé', `« ${String(record.name ?? record.id)} » est inactif. Son historique est conservé.`, 'success')
      } else {
        notify('Élément supprimé', `« ${String(record.name ?? record.id)} » a été supprimé.`, 'success')
      }
    } catch (error) {
      notify('Suppression impossible', messageErreurApi(error, 'Cet élément ne peut pas être supprimé.'), 'error')
    }
  }, [activeStore, currentUser, notify, refresh, setActiveStore])

  const signIn = useCallback(async (email: string, password: string) => {
    try {
      const user = await connecter(email, password)
      setCurrentUser(user)
      setCompanyName(user.company_name)
      setSignedIn(true)
      setNotices((current) => current.filter((notice) => notice.title !== 'Connexion impossible'))
      notify('Connexion réussie', `Bienvenue ${user.full_name}.`, 'success')
      return true
    } catch {
      notify('Connexion impossible', 'Vérifiez votre adresse e-mail et votre mot de passe.', 'error')
      return false
    }
  }, [notify, setCompanyName])

  const signOut = useCallback(async () => {
    try {
      await deconnecter()
    } catch {
      notify('Déconnexion du serveur impossible', 'La session locale a été fermée, mais le serveur n’a pas confirmé la déconnexion.', 'error')
    } finally {
      setCurrentUser(null)
      setCompanyName('StockManager')
      setSignedIn(false)
      setActiveStoreState('')
      setResources(emptyResources())
    }
  }, [notify, setCompanyName])

  const hasPermission = useCallback<ValeurContexteApplication['hasPermission']>((permission) => {
    if (!currentUser) return false
    if (currentUser.role === 'owner') return true
    const requested = Array.isArray(permission) ? permission : [permission]
    const assigned = new Set(currentUser.permissions)
    return requested.some((item) => (permissionCodes[item] ?? [item]).some((code) => assigned.has(code)))
  }, [currentUser])

  const startCashSession = useCallback<ValeurContexteApplication['startCashSession']>(async (openingAmount, comment) => {
    if (!activeStore || activeStore === TOUS_MAGASINS || !currentUser) {
      throw new Error('Sélectionnez un magasin et connectez-vous avant d’ouvrir une caisse.')
    }
    if (!Number.isFinite(openingAmount) || openingAmount < 0) {
      throw new Error('Le fonds initial doit être un montant positif ou nul.')
    }
    const store = stores.find((row) => row.name === activeStore)
    if (!store) throw new Error('Magasin actif introuvable. Actualisez les données puis réessayez.')
    const { data } = await apiClient.post<Record<string, unknown>>('/cash-sessions/open/', {
      store: Number(store.id),
      opening_amount: openingAmount,
      opening_note: comment.trim(),
    })
    const session = mapperSessionCaisse(data, new Map([[Number(store.id), String(store.name)]]))
    setCashData((current) => ({
      ...current,
      sessions: [...current.sessions.filter((row) => row.id !== session.id), session],
    }))
    await refresh()
    return session
  }, [activeStore, currentUser, refresh, stores])
  const closeCashSession = useCallback<ValeurContexteApplication['closeCashSession']>(async (countedAmount, expectedAmount, reason) => {
    if (!cashSession) throw new Error('Aucune session ouverte ne peut être clôturée pour ce magasin.')
    if (!isOwner && cashSession.cashierId !== String(currentUser?.id ?? '') &&
      !hasPermission(['Clôturer une autre caisse', 'Clôture forcée de caisse'])) {
      throw new Error(`Seul ${cashSession.cashier} peut clôturer cette session.`)
    }
    if (!Number.isFinite(countedAmount) || countedAmount < 0 || !Number.isFinite(expectedAmount)) {
      throw new Error('Les montants de clôture sont invalides.')
    }
    const difference = countedAmount - expectedAmount
    if (difference !== 0 && !reason.trim()) throw new Error('Une justification est obligatoire lorsque la caisse présente un écart.')
    const { data } = await apiClient.post<Record<string, unknown>>(`/cash-sessions/${cashSession.id}/close/`, {
      counted_amount: countedAmount,
      closing_note: reason.trim(),
    })
    const session = mapperSessionCaisse(data, new Map([[Number(data.store), String(data.store_name ?? cashSession.store)]]))
    setCashData((current) => ({
      ...current,
      sessions: current.sessions.map((row) => row.id === session.id ? session : row),
    }))
    await refresh()
    return session
  }, [cashSession, currentUser, hasPermission, isOwner, refresh])
  const addCashMovement = useCallback<ValeurContexteApplication['addCashMovement']>(async (type: TypeMouvementCaisse, amount: number, reason: string) => {
    if (!cashSession) throw new Error('Aucun mouvement ne peut être ajouté lorsque la caisse est clôturée.')
    if (!isOwner && cashSession.cashierId !== String(currentUser?.id ?? '')) {
      throw new Error(`Seul ${cashSession.cashier} peut modifier cette caisse.`)
    }
    if (!Number.isFinite(amount) || amount <= 0 || !reason.trim()) {
      throw new Error('Saisissez un montant supérieur à zéro et un motif.')
    }
    const movementTypes: Record<TypeMouvementCaisse, string> = {
      Entrée: 'in',
      Dépense: 'expense',
      Retrait: 'withdraw',
    }
    const { data } = await apiClient.post<Record<string, unknown>>('/cash-movements/', {
      cash_session: Number(cashSession.id),
      movement_type: movementTypes[type],
      amount,
      reason: reason.trim(),
      occurred_at: new Date().toISOString(),
    })
    const movement = mapperMouvementCaisse(data)
    setCashData((current) => ({
      ...current,
      movements: [...current.movements.filter((row) => row.id !== movement.id), movement],
    }))
    await refresh()
  }, [cashSession, currentUser, isOwner, refresh])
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
    notificationsError,
    notificationsLoading,
    companyResources: resources,
    openCashSessionCount: cashSessions.filter((session) => session.status === 'open').length,
    openCashStores: cashSessions.filter((session) => session.status === 'open').map((session) => session.store),
    activeStore,
    setActiveStore,
    companyName,
    setCompanyName,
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
    addReceivedPurchase,
    updateRecord,
    deleteRecord,
    adjustStoreProductStock,
    cashSessionOpen: cashSession !== null && !cashSessionNeedsClosing,
    cashSessionNeedsClosing,
    cashOpeningAmount: cashSession?.openingAmount ?? 0,
    cashSession,
    cashSessions,
    cashMovements,
    startCashSession,
    closeCashSession,
    addCashMovement,
    refreshData: refresh,
    refreshSalesData,
  }), [
    resources, notificationsError, notificationsLoading, cashSession, cashSessionNeedsClosing, cashSessions, activeStore, setActiveStore, companyName, setCompanyName, currentAccount, isOwner, hasPermission,
    notify, sidebarOpen, signedIn, signIn, signOut, notices, dismissNotice, addRecord, addReceivedPurchase, updateRecord, deleteRecord,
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
  if (key === 'categories') {
    return {
      name: record.name,
      status: statutApi(record.status),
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
      permissions: String(record.permissions ?? '').split(',').map((label) => label.trim()).filter(Boolean).flatMap((label) => permissionCodes[label] ?? [label]),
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
  if (label === 'Responsable' || label === 'Manager' || label === 'Gérant') return 'manager'
  if (label === 'Magasinier') return 'storekeeper'
  if (label === 'Comptable') return 'accountant'
  if (label === 'Personnalisé') return 'custom'
  return 'cashier'
}
