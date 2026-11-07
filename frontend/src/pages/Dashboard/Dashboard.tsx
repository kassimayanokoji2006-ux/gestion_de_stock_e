import {
  ArrowRight,
  ArrowUpRight,
  Boxes,
  CircleDollarSign,
  ClipboardCheck,
  CreditCard,
  Package,
  ShoppingCart,
  Truck,
  Users,
  Wallet,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Link } from 'react-router-dom'
import { useState, type ChangeEvent } from 'react'
import PageHeading from '../../components/common/PageHeading'
import StatCard from '../../components/common/StatCard'
import StatusBadge from '../../components/common/StatusBadge'
import Button from '../../components/common/Button'
import Modal from '../../components/common/Modal'
import { ALL_STORES, dashboardSales, initialResources } from '../../data/demoData'
import type { DemoRecord } from '../../types'
import { useApp } from '../../contexts/useApp'
import { formatMoney } from '../../utils/format'
import './Dashboard.css'

const storeColors = ['#1B2A49', '#FCA311', '#6B7280', '#E5E5E5']

const topProducts = [
  { name: 'Ciment Portland 50 kg', count: 48 },
  { name: 'Tôle galvanisée 2 m', count: 35 },
  { name: 'Câble électrique 2,5 mm²', count: 28 },
  { name: 'Tuyau PVC 100 mm', count: 18 },
]

type DashboardDetail = 'sales' | 'purchases' | 'customers' | 'stock' | 'receivables' | 'cash'

export default function Dashboard() {
  const { resources, companyResources, activeStore, isOwner, cashSessionOpen, openCashSessionCount, openCashStores } = useApp()
  const [period, setPeriod] = useState('7 derniers jours')
  const [selectedDashboardStore, setSelectedDashboardStore] = useState(ALL_STORES)
  const [detail, setDetail] = useState<DashboardDetail | null>(null)
  const dashboardStore = isOwner ? selectedDashboardStore : activeStore
  const dashboardScope = isOwner && dashboardStore === ALL_STORES
    ? 'toute votre entreprise'
    : dashboardStore || 'votre compte'
  const scopeRecords = (records: DemoRecord[]) => !isOwner || dashboardStore === ALL_STORES
    ? records
    : records.filter((record) => record.store === dashboardStore)
  const dashboardStores = isOwner ? companyResources.stores : resources.stores
  const sales = scopeRecords(isOwner ? companyResources.sales : resources.sales)
  const purchases = scopeRecords(isOwner ? companyResources.purchases : resources.purchases)
  const customers = scopeRecords(isOwner ? companyResources.customers : resources.customers)
  const products = scopeRecords(isOwner ? companyResources.products : resources.products)
  const receivables = scopeRecords(isOwner ? companyResources.receivables : resources.receivables)
  const salesTotal = sales.reduce((sum, sale) => sum + Number(sale.total), 0)
  const purchaseTotal = purchases.reduce((sum, purchase) => sum + Number(purchase.amount), 0)
  const customerBalance = customers.reduce((sum, customer) => sum + Number(customer.balance ?? 0), 0)
  const inventoryTotal = products.reduce((sum, product) => sum + Number(product.stock), 0)
  const receivablesTotal = receivables.reduce((sum, item) => sum + Number(item.amount) - Number(item.paid), 0)
  const salesScale = salesTotal / initialResources.sales.reduce((sum, sale) => sum + Number(sale.total), 0)
  const purchaseScale = purchaseTotal / initialResources.purchases.reduce((sum, purchase) => sum + Number(purchase.amount), 0)
  const lowStock = products.filter((product) => product.status === 'Stock bas' || product.status === 'Rupture')
  const stockDetailProducts = [...products].sort((first, second) => {
    const firstPriority = first.status === 'Rupture' ? 0 : first.status === 'Stock bas' ? 1 : 2
    const secondPriority = second.status === 'Rupture' ? 0 : second.status === 'Stock bas' ? 1 : 2
    return firstPriority - secondPriority
  })
  const salesByStore = dashboardStores
    .filter((store) => dashboardStore === ALL_STORES || store.name === dashboardStore)
    .map((store, index) => ({
      name: String(store.name),
      amount: sales.filter((sale) => sale.store === store.name).reduce((sum, sale) => sum + Number(sale.total), 0),
      color: storeColors[index % storeColors.length],
    }))
  const storeSales = isOwner || dashboardStore === ALL_STORES
    ? salesByStore
    : salesByStore.map((store) => ({ ...store, amount: salesTotal }))
  const storeSalesTotal = storeSales.reduce((sum, store) => sum + store.amount, 0)
  const storeSalesShares = storeSales.map((store) => ({
    ...store,
    value: storeSalesTotal > 0 ? Math.round((store.amount / storeSalesTotal) * 100) : 0,
  }))
  const chartData = dashboardSales.map((item, index) => {
    const periodFactor = period === '7 derniers jours' ? 1 : 0.72 + (index % 3) * 0.16
    return {
      ...item,
      sales: Math.round(item.sales * salesScale * periodFactor),
      purchases: Math.round(item.purchases * purchaseScale * periodFactor),
    }
  })
  const activeStoreCount = dashboardStores.filter((store) => store.status === 'Actif').length
  const selectedStoreCashOpen = openCashStores.includes(dashboardStore)
  const dashboardOpenCashCount = isOwner && dashboardStore !== ALL_STORES
    ? Number(selectedStoreCashOpen)
    : openCashSessionCount
  const dueReceivables = receivables.filter((record) => Number(record.amount) > Number(record.paid))
  const detailTitle: Record<DashboardDetail, string> = {
    sales: 'Détail des ventes',
    purchases: 'Détail des achats',
    customers: 'Liste des clients',
    stock: 'Alertes de stock',
    receivables: 'Créances à recevoir',
    cash: 'État des caisses',
  }
  const detailRoute: Record<DashboardDetail, string> = {
    sales: '/sales',
    purchases: '/purchases',
    customers: '/customers',
    stock: '/stock',
    receivables: '/receivables',
    cash: '/cash',
  }
  const cashStores = dashboardStores.filter((store) => (
    dashboardStore === ALL_STORES || store.name === dashboardStore
  ))
  const cashDetailStores = isOwner
    ? cashStores
    : cashStores.filter((store) => store.name === activeStore)

  function selectDashboardStore(event: ChangeEvent<HTMLSelectElement>) {
    setSelectedDashboardStore(event.target.value)
  }

  return (
    <div className="dashboard-page">
      <PageHeading
        eyebrow="Mardi 4 novembre 2026"
        title="Vue d’ensemble"
        description={`Voici un aperçu de l’activité de ${dashboardScope}.`}
        actions={isOwner && <label className="dashboard-store-filter"><span>Vue du tableau de bord</span><select value={selectedDashboardStore} onChange={selectDashboardStore}><option value={ALL_STORES}>Tous les magasins</option>{dashboardStores.filter((store) => store.status === 'Actif').map((store) => <option key={store.id} value={String(store.name)}>{String(store.name)}</option>)}</select></label>}
      />
      <section className="stats-grid" aria-label="Indicateurs clés">
        <StatCard label="Ventes enregistrées" value={formatMoney(salesTotal)} detail={`${sales.length} facture(s) · ${dashboardScope}`} icon={CircleDollarSign} tone="blue" onClick={() => setDetail('sales')} />
        <StatCard label="Achats enregistrés" value={formatMoney(purchaseTotal)} detail={`${purchases.length} facture(s) · ${dashboardScope}`} icon={Truck} tone="amber" onClick={() => setDetail('purchases')} />
        <StatCard label="Clients" value={String(customers.length)} detail={`${formatMoney(customerBalance)} de solde client`} icon={Users} tone="green" onClick={() => setDetail('customers')} />
        <StatCard label="Articles en stock" value={new Intl.NumberFormat('fr-FR').format(inventoryTotal)} detail={`dans ${dashboardScope}`} icon={Boxes} tone="sky" onClick={() => setDetail('stock')} />
        <StatCard label="Créances à recevoir" value={formatMoney(receivablesTotal)} detail={`${dueReceivables.length} facture(s) en cours`} icon={CreditCard} tone="amber" onClick={() => setDetail('receivables')} />
        <StatCard label={isOwner && dashboardStore === ALL_STORES ? 'Caisses ouvertes' : 'État de la caisse'} value={isOwner && dashboardStore === ALL_STORES ? String(dashboardOpenCashCount) : (isOwner ? selectedStoreCashOpen : cashSessionOpen) ? 'Ouverte' : 'Fermée'} detail={isOwner && dashboardStore === ALL_STORES ? `sur ${activeStoreCount} magasins actifs` : (isOwner ? selectedStoreCashOpen : cashSessionOpen) ? `Session de ${dashboardStore}` : 'Aucune session ouverte'} icon={Wallet} tone={dashboardOpenCashCount > 0 ? 'green' : 'blue'} onClick={() => setDetail('cash')} />
      </section>

      {detail && <Modal title={detailTitle[detail]} description={`Informations pour ${dashboardScope}.`} onClose={() => setDetail(null)} wide className="modal--dashboard">
        {detail === 'sales' && <div className="dashboard-detail">
          <div className="dashboard-detail-summary"><span>{sales.length} facture(s)</span><strong>{formatMoney(salesTotal)}</strong></div>
          {sales.length === 0 ? <p className="dashboard-detail-empty">Aucune vente enregistrée pour cette vue.</p> : <div className="dashboard-detail-list">
            {sales.map((sale) => <div className="dashboard-detail-row" key={sale.id}>
              <span><strong>{String(sale.id)}</strong><small>{String(sale.date)} · {String(sale.customer)}{isOwner && dashboardStore === ALL_STORES ? ` · ${String(sale.store)}` : ''}</small></span>
              <span className="dashboard-detail-value">{formatMoney(Number(sale.total))}<StatusBadge status={String(sale.status)} /></span>
            </div>)}
          </div>}
        </div>}
        {detail === 'purchases' && <div className="dashboard-detail">
          <div className="dashboard-detail-summary"><span>{purchases.length} facture(s) fournisseur</span><strong>{formatMoney(purchaseTotal)}</strong></div>
          {purchases.length === 0 ? <p className="dashboard-detail-empty">Aucun achat enregistré pour cette vue.</p> : <div className="dashboard-detail-list">
            {purchases.map((purchase) => <div className="dashboard-detail-row" key={purchase.id}>
              <span><strong>{String(purchase.id)} · {String(purchase.supplier)}</strong><small>{String(purchase.date)}{isOwner && dashboardStore === ALL_STORES ? ` · ${String(purchase.store)}` : ''}</small></span>
              <span className="dashboard-detail-value">{formatMoney(Number(purchase.amount))}<StatusBadge status={String(purchase.status)} /></span>
            </div>)}
          </div>}
        </div>}
        {detail === 'customers' && <div className="dashboard-detail">
          <div className="dashboard-detail-summary"><span>{customers.length} client(s) enregistré(s)</span><strong>{formatMoney(customerBalance)} de solde dû</strong></div>
          {customers.length === 0 ? <p className="dashboard-detail-empty">Aucun client enregistré pour cette vue.</p> : <div className="dashboard-detail-list">
            {customers.map((customer) => <div className="dashboard-detail-row" key={customer.id}>
              <span><strong>{String(customer.name)}</strong><small>{String(customer.id)} · {String(customer.type)}{customer.phone ? ` · ${String(customer.phone)}` : ''}</small></span>
              <span className="dashboard-detail-value">{formatMoney(Number(customer.balance ?? 0))}<StatusBadge status={String(customer.status)} /></span>
            </div>)}
          </div>}
        </div>}
        {detail === 'stock' && <div className="dashboard-detail">
          <div className="dashboard-detail-summary"><span>{products.length} référence(s) suivie(s) · {lowStock.length} alerte(s)</span><strong>{new Intl.NumberFormat('fr-FR').format(inventoryTotal)} article(s)</strong></div>
          {products.length === 0 ? <p className="dashboard-detail-empty">Aucun produit enregistré pour cette vue.</p> : <div className="dashboard-detail-list">
            {stockDetailProducts.map((product) => <div className="dashboard-detail-row" key={product.id}>
              <span><strong>{String(product.name)}</strong><small>{String(product.category)} · {isOwner && dashboardStore === ALL_STORES ? `${String(product.store)} · ` : ''}{Number(product.stock)} {String(product.unit)} disponible(s)</small></span>
              <StatusBadge status={String(product.status)} />
            </div>)}
          </div>}
        </div>}
        {detail === 'receivables' && <div className="dashboard-detail">
          <div className="dashboard-detail-summary"><span>{dueReceivables.length} créance(s) non réglée(s)</span><strong>{formatMoney(receivablesTotal)}</strong></div>
          {dueReceivables.length === 0 ? <p className="dashboard-detail-empty">Aucune créance à recevoir pour cette vue.</p> : <div className="dashboard-detail-list">
            {dueReceivables.map((receivable) => <div className="dashboard-detail-row" key={receivable.id}>
              <span><strong>{String(receivable.customer)}</strong><small>{String(receivable.id)} · Échéance : {String(receivable.dueDate)}</small></span>
              <span className="dashboard-detail-value">{formatMoney(Number(receivable.amount) - Number(receivable.paid))}<StatusBadge status={String(receivable.status)} /></span>
            </div>)}
          </div>}
        </div>}
        {detail === 'cash' && <div className="dashboard-detail">
          <div className="dashboard-detail-summary"><span>{dashboardStore === ALL_STORES ? `${activeStoreCount} magasin(s) actif(s)` : dashboardScope}</span><strong>{dashboardStore === ALL_STORES ? `${dashboardOpenCashCount} ouverte(s)` : selectedStoreCashOpen || (!isOwner && cashSessionOpen) ? 'Ouverte' : 'Fermée'}</strong></div>
          <div className="dashboard-detail-list">
            {cashDetailStores.map((store) => {
              const isOpen = isOwner ? openCashStores.includes(String(store.name)) : cashSessionOpen
              return <div className="dashboard-detail-row" key={store.id}>
                <span><strong>{String(store.name)}</strong><small>{String(store.location ?? '')}{store.manager ? ` · Responsable : ${String(store.manager)}` : ''}</small></span>
                <StatusBadge status={isOpen ? 'Ouverte' : 'Fermée'} />
              </div>
            })}
            {cashDetailStores.length === 0 && <p className="dashboard-detail-empty">Aucun magasin disponible pour cette vue.</p>}
          </div>
        </div>}
        <div className="dashboard-detail-actions">
          <Button variant="secondary" type="button" onClick={() => setDetail(null)}>Fermer</Button>
          <Link className="button button--primary button--medium" to={detailRoute[detail]} onClick={() => setDetail(null)}>Ouvrir le module</Link>
        </div>
      </Modal>}

      <section className="dashboard-grid">
        <article className="panel sales-chart-panel">
          <div className="panel-heading">
            <div><h2>Activité commerciale</h2><p>Évolution des ventes et des achats</p></div>
            <label className="period-select">
              <span className="sr-only">Période du graphique</span>
              <select value={period} onChange={(event) => setPeriod(event.target.value)}>
                <option>7 derniers jours</option>
                <option>Cette semaine</option>
              </select>
            </label>
          </div>
          <div className="chart-legend">
            <span><i className="legend-dot legend-dot--sales" />Ventes</span>
            <span><i className="legend-dot legend-dot--purchases" />Achats</span>
          </div>
          <div className="sales-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 4, left: -14, bottom: 0 }}>
                <defs>
                  <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#1B2A49" stopOpacity={0.16} /><stop offset="95%" stopColor="#1B2A49" stopOpacity={0} /></linearGradient>
                  <linearGradient id="purchasesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#FCA311" stopOpacity={0.28} /><stop offset="95%" stopColor="#FCA311" stopOpacity={0} /></linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="#edf1f5" strokeDasharray="3 3" />
                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#8b98a8', fontSize: 10 }} dy={8} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#9aa5b2', fontSize: 9 }} tickFormatter={(value: number) => `${value / 1000000} M`} />
                <Tooltip formatter={(value) => [formatMoney(Number(value)), '']} contentStyle={{ border: '1px solid #e8edf4', borderRadius: 9, fontSize: 11 }} />
                <Area type="monotone" dataKey="sales" name="Ventes" stroke="#1B2A49" strokeWidth={2.5} fill="url(#salesFill)" />
                <Area type="monotone" dataKey="purchases" name="Achats" stroke="#FCA311" strokeWidth={2} fill="url(#purchasesFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="panel store-share-panel">
          <div className="panel-heading"><div><h2>Ventes par magasin</h2><p>Répartition du chiffre d’affaires</p></div><Link to="/reports" aria-label="Voir les rapports"><ArrowUpRight /></Link></div>
          <div className="store-share-chart">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={storeSalesShares} dataKey="value" nameKey="name" innerRadius={58} outerRadius={78} paddingAngle={4} stroke="none">
                  {storeSalesShares.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                </Pie>
                <Tooltip formatter={(value) => [`${value}%`, 'Part']} />
              </PieChart>
            </ResponsiveContainer>
            <div className="store-share-total"><strong>{storeSalesTotal > 0 ? '100%' : '0%'}</strong><span>cette semaine</span></div>
          </div>
          <div className="store-share-legend">
            {storeSalesShares.map((item) => <span key={item.name}><i style={{ backgroundColor: item.color }} />{item.name}<strong>{item.value}%</strong></span>)}
          </div>
        </article>

        <article className="panel recent-sales-panel">
          <div className="panel-heading"><div><h2>Ventes récentes</h2><p>{isOwner ? 'Dernières opérations · tous magasins' : 'Les dernières opérations enregistrées'}</p></div><Link to="/sales">Voir les ventes <ArrowRight /></Link></div>
          <div className="recent-sales-table">
            <div className={`mini-table-head ${isOwner ? 'mini-table-head--admin' : ''}`}><span>FACTURE</span>{isOwner && <span>MAGASIN</span>}<span>CLIENT</span><span>MONTANT</span><span>STATUT</span></div>
            {sales.slice(0, 4).map((sale) => (
              <div className={`mini-table-row ${isOwner ? 'mini-table-row--admin' : ''}`} key={sale.id}>
                <strong>{String(sale.id)}</strong>
                {isOwner && <span>{String(sale.store)}</span>}
                <span>{String(sale.customer)}</span>
                <b>{formatMoney(Number(sale.total))}</b>
                <StatusBadge status={String(sale.status)} />
              </div>
            ))}
          </div>
        </article>

        <article className="panel stock-alert-panel">
          <div className="panel-heading"><div><h2>Alertes de stock</h2><p>{lowStock.length} produits à surveiller</p></div><Link to="/stock">Voir le stock <ArrowRight /></Link></div>
          <div className="stock-alert-list">
            {lowStock.map((product) => (
              <div className="stock-alert-item" key={product.id}>
                <span className={`stock-alert-icon ${product.status === 'Rupture' ? 'stock-alert-icon--empty' : ''}`}><Package /></span>
                <span className="stock-alert-copy"><strong>{String(product.name)}</strong><small>{isOwner ? `${String(product.store)} · ` : ''}{String(product.category)}</small></span>
                <span className="stock-alert-amount">{Number(product.stock)} {String(product.unit)}</span>
                <StatusBadge status={String(product.status)} />
              </div>
            ))}
          </div>
        </article>

        <article className="panel top-products-panel">
          <div className="panel-heading"><div><h2>Produits les plus vendus</h2><p>Cette semaine</p></div><Link to="/reports" aria-label="Voir les rapports"><ArrowUpRight /></Link></div>
          <div className="top-products-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topProducts.map((product) => ({ ...product, count: Math.round(product.count * salesScale) }))} layout="vertical" margin={{ left: 3, right: 12, top: 4, bottom: 0 }}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="name" width={142} axisLine={false} tickLine={false} tick={{ fill: '#6f7d8f', fontSize: 9 }} />
                <Tooltip cursor={{ fill: '#f5f8fb' }} />
                <Bar dataKey="count" name="Articles vendus" fill="#1B2A49" radius={[0, 5, 5, 0]} barSize={13} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="panel quick-actions-panel">
          <div className="panel-heading"><div><h2>Accès rapides</h2><p>Les opérations courantes</p></div></div>
          <div className="quick-actions">
            <Link to="/sales"><span><ShoppingCart /></span><strong>Nouvelle vente</strong><ArrowRight /></Link>
            <Link to="/purchases"><span><Truck /></span><strong>Réception d’achat</strong><ArrowRight /></Link>
            <Link to="/stock"><span><ClipboardCheck /></span><strong>Lancer un inventaire</strong><ArrowRight /></Link>
            <Link to="/cash"><span><Wallet /></span><strong>Suivi de caisse</strong><ArrowRight /></Link>
          </div>
        </article>
      </section>
    </div>
  )
}
