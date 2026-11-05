import {
  ArrowRight,
  ArrowUpRight,
  Boxes,
  CircleDollarSign,
  ClipboardCheck,
  CreditCard,
  Package,
  Plus,
  ShoppingCart,
  Truck,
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
import { useState } from 'react'
import PageHeading from '../../components/common/PageHeading'
import StatCard from '../../components/common/StatCard'
import StatusBadge from '../../components/common/StatusBadge'
import Button from '../../components/common/Button'
import { dashboardSales, initialResources } from '../../data/demoData'
import { useApp } from '../../contexts/useApp'
import { formatMoney } from '../../utils/format'
import './Dashboard.css'

const storeColors = ['#052659', '#5483b3', '#c1e8ff', '#7da0c4']

const topProducts = [
  { name: 'Ciment Portland 50 kg', count: 48 },
  { name: 'Tôle galvanisée 2 m', count: 35 },
  { name: 'Câble électrique 2,5 mm²', count: 28 },
  { name: 'Tuyau PVC 100 mm', count: 18 },
]

export default function Dashboard() {
  const { resources, activeStore, currentAccount, cashSessionOpen, notify } = useApp()
  const [period, setPeriod] = useState('7 derniers jours')
  const sales = resources.sales
  const salesTotal = sales.reduce((sum, sale) => sum + Number(sale.total), 0)
  const purchaseTotal = resources.purchases.reduce((sum, purchase) => sum + Number(purchase.amount), 0)
  const inventoryTotal = resources.products.reduce((sum, product) => sum + Number(product.stock), 0)
  const receivablesTotal = resources.receivables.reduce((sum, item) => sum + Number(item.amount) - Number(item.paid), 0)
  const salesScale = salesTotal / initialResources.sales.reduce((sum, sale) => sum + Number(sale.total), 0)
  const purchaseScale = purchaseTotal / initialResources.purchases.reduce((sum, purchase) => sum + Number(purchase.amount), 0)
  const lowStock = resources.products.filter((product) => product.status === 'Stock bas' || product.status === 'Rupture')
  const salesByStore = resources.stores.map((store, index) => ({
    name: String(store.name),
    amount: sales.filter((sale) => sale.store === store.name).reduce((sum, sale) => sum + Number(sale.total), 0),
    color: storeColors[index % storeColors.length],
  }))
  const storeSales = activeStore === 'Tous les magasins'
    ? salesByStore
    : salesByStore.filter((store) => store.name === activeStore).map((store) => ({ ...store, amount: salesTotal }))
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

  return (
    <div className="dashboard-page">
      <PageHeading
        eyebrow="Mardi 4 novembre 2026"
        title={`Bonjour ${String(currentAccount.name)} 👋`}
        description={`Voici un aperçu de l’activité de ${activeStore === 'Tous les magasins' ? 'votre entreprise' : activeStore || 'votre compte'}.`}
        actions={<Button icon={<Plus />} onClick={() => notify('Nouvelle opération', 'Choisissez un module dans la navigation pour lancer une opération de démonstration.', 'info')}>Nouvelle opération</Button>}
      />
      <div className="dashboard-demo-note"><span className="demo-dot" /> Données de démonstration — ces chiffres ne proviennent pas du serveur métier.</div>
      <section className="stats-grid" aria-label="Indicateurs clés">
        <StatCard label="Ventes enregistrées" value={formatMoney(salesTotal)} detail={`${sales.length} facture(s) dans ${activeStore}`} icon={CircleDollarSign} tone="blue" />
        <StatCard label="Articles en stock" value={new Intl.NumberFormat('fr-FR').format(inventoryTotal)} detail={`dans ${activeStore}`} icon={Boxes} tone="sky" />
        <StatCard label="Créances à recevoir" value={formatMoney(receivablesTotal)} detail={`${resources.receivables.length} facture(s) de crédit`} icon={CreditCard} tone="amber" />
        <StatCard label="État de la caisse" value={cashSessionOpen ? 'Ouverte' : 'Fermée'} detail={cashSessionOpen ? 'Session de ce magasin' : 'Aucune session ouverte'} icon={Wallet} tone={cashSessionOpen ? 'green' : 'blue'} />
      </section>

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
                  <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#5483b3" stopOpacity={0.19} /><stop offset="95%" stopColor="#5483b3" stopOpacity={0} /></linearGradient>
                  <linearGradient id="purchasesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#c1e8ff" stopOpacity={0.56} /><stop offset="95%" stopColor="#c1e8ff" stopOpacity={0} /></linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="#edf1f5" strokeDasharray="3 3" />
                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#8b98a8', fontSize: 10 }} dy={8} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#9aa5b2', fontSize: 9 }} tickFormatter={(value: number) => `${value / 1000000} M`} />
                <Tooltip formatter={(value) => [formatMoney(Number(value)), '']} contentStyle={{ border: '1px solid #e8edf4', borderRadius: 9, fontSize: 11 }} />
                <Area type="monotone" dataKey="sales" name="Ventes" stroke="#5483b3" strokeWidth={2.5} fill="url(#salesFill)" />
                <Area type="monotone" dataKey="purchases" name="Achats" stroke="#9bc5e4" strokeWidth={2} fill="url(#purchasesFill)" />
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
          <div className="panel-heading"><div><h2>Ventes récentes</h2><p>Les dernières opérations enregistrées</p></div><Link to="/sales">Voir les ventes <ArrowRight /></Link></div>
          <div className="recent-sales-table">
            <div className="mini-table-head"><span>FACTURE</span><span>CLIENT</span><span>MONTANT</span><span>STATUT</span></div>
            {sales.slice(0, 4).map((sale) => (
              <div className="mini-table-row" key={sale.id}>
                <strong>{String(sale.id)}</strong>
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
                <span className="stock-alert-copy"><strong>{String(product.name)}</strong><small>{String(product.category)}</small></span>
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
                <Bar dataKey="count" name="Articles vendus" fill="#5483b3" radius={[0, 5, 5, 0]} barSize={13} />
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
