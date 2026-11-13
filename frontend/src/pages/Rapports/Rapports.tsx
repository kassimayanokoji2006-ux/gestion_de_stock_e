import {
  ArrowDownRight,
  ArrowUpRight,
  Download,
  Eye,
  PackageCheck,
  Printer,
  ShoppingCart,
  UsersRound,
  WalletCards,
  type LucideIcon,
} from 'lucide-react'
import { useMemo, useState, type CSSProperties } from 'react'
import {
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
import Bouton from '../../composants/commun/Bouton'
import TitrePage from '../../composants/commun/TitrePage'
import { TOUS_MAGASINS } from '../../donnees/donneesDemo'
import { useApp } from '../../contextes/utiliserApplication'
import { formaterArgent } from '../../utilitaires/formatage'
import { telechargerCsv, telechargerXlsx } from '../../utilitaires/tableur'
import './Rapports.css'

type Variation = {
  value: string
  direction: 'positive' | 'negative'
}

type KpiCardProps = {
  label: string
  value: string
  icon: LucideIcon
  variation: Variation
  featured?: boolean
}

type CustomerHabitPoint = {
  month: string
  seenProducts: number
  sales: number
}

type CountryGrowth = {
  name: string
  flag: string
  share: number
}

const chartShades = [
  'var(--couleur-graphique-1)',
  'var(--couleur-graphique-2)',
  'var(--couleur-graphique-3)',
  'var(--couleur-graphique-4)',
  'var(--couleur-graphique-5)',
]

const customerHabits: CustomerHabitPoint[] = [
  { month: 'Jan', seenProducts: 19000, sales: 26000 },
  { month: 'Feb', seenProducts: 24000, sales: 31000 },
  { month: 'Mar', seenProducts: 22000, sales: 28000 },
  { month: 'Apr', seenProducts: 29000, sales: 35000 },
  { month: 'May', seenProducts: 26000, sales: 32000 },
  { month: 'Jun', seenProducts: 33000, sales: 38000 },
]

const customerGrowthBubbles = [
  { value: '72%', size: 78, shade: chartShades[0] },
  { value: '48%', size: 62, shade: chartShades[1] },
  { value: '35%', size: 52, shade: chartShades[2] },
  { value: '22%', size: 42, shade: chartShades[3] },
]

const countryGrowth: CountryGrowth[] = [
  { name: 'Madagascar', flag: '🇲🇬', share: 78 },
  { name: 'France', flag: '🇫🇷', share: 56 },
  { name: 'India', flag: '🇮🇳', share: 42 },
  { name: 'South Africa', flag: '🇿🇦', share: 28 },
]

function VariationBadge({ value, direction }: Variation) {
  const TrendIcon = direction === 'positive' ? ArrowUpRight : ArrowDownRight

  return (
    <span className={`report-variation report-variation--${direction}`}>
      <TrendIcon aria-hidden="true" size={14} />
      {value}
    </span>
  )
}

function KpiCard({ label, value, icon: Icon, variation, featured = false }: KpiCardProps) {
  return (
    <article className={`report-kpi-card${featured ? ' report-kpi-card--featured' : ''}`}>
      <div className="report-kpi-top">
        <span className="report-kpi-icon"><Icon aria-hidden="true" size={19} /></span>
        <VariationBadge {...variation} />
      </div>
      <div className="report-kpi-copy">
        <span className="report-kpi-label">{label}</span>
        <strong className="report-kpi-value">{value}</strong>
        <span className="report-kpi-foot">vs last month</span>
      </div>
    </article>
  )
}

function PeriodSelect({
  value,
  options,
  onChange,
  label,
}: {
  value: string
  options: string[]
  onChange: (value: string) => void
  label: string
}) {
  return (
    <label className="report-period-select">
      <span className="report-visually-hidden">{label}</span>
      <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => <option key={option}>{option}</option>)}
      </select>
    </label>
  )
}

function CustomerHabitsCard() {
  const [period, setPeriod] = useState('This year')

  return (
    <article className="report-panel report-habits-card">
      <div className="report-panel-heading">
        <div>
          <h2>Customer Habits</h2>
          <p>Track your customers habit</p>
        </div>
        <PeriodSelect
          label="Customer habits period"
          value={period}
          options={['This year', 'Last year']}
          onChange={setPeriod}
        />
      </div>
      <div className="report-habits-legend" aria-label="Chart legend">
        <span><i className="report-legend-dot report-legend-dot--light" />Seen Products</span>
        <span><i className="report-legend-dot report-legend-dot--dark" />Sales</span>
      </div>
      <div className="report-chart report-chart--habits">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={customerHabits} margin={{ top: 4, right: 4, bottom: 0, left: -18 }} barGap={9}>
            <CartesianGrid vertical={false} stroke="var(--couleur-bordure)" strokeDasharray="4 6" />
            <XAxis
              dataKey="month"
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'var(--couleur-estompee)', fontSize: 11 }}
              dy={8}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              domain={[0, 40000]}
              ticks={[0, 10000, 20000, 30000, 40000]}
              tickFormatter={(value: number) => value === 0 ? '0' : `${value / 1000}K`}
              tick={{ fill: 'var(--couleur-estompee)', fontSize: 10 }}
            />
            <Tooltip
              formatter={(value) => [Number(value).toLocaleString('en-US'), '']}
              contentStyle={{
                background: 'var(--couleur-fond)',
                border: '1px solid var(--couleur-bordure)',
                borderRadius: 'var(--rayon-moyen)',
                boxShadow: 'var(--ombre-carte)',
              }}
            />
            <Bar dataKey="seenProducts" name="Seen Products" fill="var(--couleur-graphique-4)" radius={[18, 18, 18, 18]} maxBarSize={20} />
            <Bar dataKey="sales" name="Sales" fill="var(--couleur-accent)" radius={[18, 18, 18, 18]} maxBarSize={20} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </article>
  )
}

function ProductStatisticCard({
  distribution,
  period,
  onPeriodChange,
}: {
  distribution: { name: string; value: number }[]
  period: string
  onPeriodChange: (value: string) => void
}) {
  return (
    <article className="report-panel report-product-card">
      <div className="report-panel-heading">
        <div>
          <h2>Product Statistic</h2>
          <p>Sales by product category</p>
        </div>
        <PeriodSelect label="Product statistics period" value={period} options={['Today', 'This week']} onChange={onPeriodChange} />
      </div>
      <div className="report-chart report-chart--pie">
        {distribution.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={distribution} dataKey="value" nameKey="name" outerRadius="88%" paddingAngle={2}>
                {distribution.map((item, index) => (
                  <Cell key={item.name} fill={chartShades[index % chartShades.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(value) => [`${Number(value)}%`, 'Share']} />
            </PieChart>
          </ResponsiveContainer>
        ) : (
          <div className="report-chart-empty">No product data available</div>
        )}
      </div>
      <ul className="report-category-list">
        {distribution.map((item, index) => (
          <li key={item.name}>
            <span className="report-category-name">
              <i style={{ background: chartShades[index % chartShades.length] }} />
              {item.name}
            </span>
            <strong>{item.value}%</strong>
            <VariationBadge
              value={['8.2%', '5.4%', '3.1%', '1.8%'][index % 4]}
              direction={index === 2 ? 'negative' : 'positive'}
            />
          </li>
        ))}
      </ul>
    </article>
  )
}

function CustomerGrowthCard({
  period,
  onPeriodChange,
}: {
  period: string
  onPeriodChange: (value: string) => void
}) {
  return (
    <article className="report-panel report-growth-card">
      <div className="report-panel-heading">
        <div>
          <h2>Customer Growth</h2>
          <p>Customers by location</p>
        </div>
        <PeriodSelect label="Customer growth period" value={period} options={['Today', 'This week']} onChange={onPeriodChange} />
      </div>
      <div className="report-growth-content">
        <div className="report-bubbles" aria-label="Customer growth percentages">
          {customerGrowthBubbles.map((bubble) => (
            <span
              key={bubble.value}
              className="report-bubble"
              style={{
                width: bubble.size,
                height: bubble.size,
                background: bubble.shade,
              } satisfies CSSProperties}
            >
              {bubble.value}
            </span>
          ))}
        </div>
        <ul className="report-country-list">
          {countryGrowth.map((country) => (
            <li key={country.name}>
              <span className="report-country-label"><span aria-hidden="true">{country.flag}</span>{country.name}</span>
              <span className="report-progress-track">
                <span style={{ width: `${country.share}%` }} />
              </span>
            </li>
          ))}
        </ul>
      </div>
    </article>
  )
}

export default function Rapports() {
  const { resources, activeStore, setActiveStore, currentAccount, isOwner, notify } = useApp()
  const [period, setPeriod] = useState('Cette semaine')
  const [productPeriod, setProductPeriod] = useState('Today')
  const [growthPeriod, setGrowthPeriod] = useState('Today')
  const attribueMagasinIds = String(currentAccount.storeIds ?? '').split(',').filter(Boolean)
  const autoriseStores = resources.stores.filter((magasin) => (
    magasin.status === 'Actif' && (isOwner || attribueMagasinIds.includes(magasin.id))
  ))
  const totalVentes = useMemo(
    () => resources.sales.reduce((sum, article) => sum + Number(article.total), 0),
    [resources.sales],
  )
  const categorieTotals = resources.products.reduce<Record<string, number>>((totals, produit) => {
    const categorie = String(produit.category ?? 'Autres')
    totals[categorie] = (totals[categorie] ?? 0) + Number(produit.stock)
    return totals
  }, {})
  const stockTotal = Object.values(categorieTotals).reduce((sum, quantite) => sum + quantite, 0)
  const stockRepartition = Object.entries(categorieTotals).map(([name, quantity]) => ({
    name,
    value: stockTotal > 0 ? Math.round((quantity / stockTotal) * 100) : 0,
  }))
  const dateDuJour = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date())

  function exporterRapport() {
    const rapportRows = [
      ['Magasin', activeStore],
      ['Période', period],
      ['Ventes', String(totalVentes)],
      ['Créances', String(resources.receivables.reduce((sum, article) => sum + Number(article.amount) - Number(article.paid), 0))],
    ]
    telechargerCsv('rapport-stockmanager.csv', ['Indicateur', 'Valeur'], rapportRows)
    notify('Rapport exporté', 'Le fichier CSV contient les données affichées. Les exports PDF/Excel complets nécessitent une API.', 'info')
  }

  function exporterExcel() {
    const rapportRows = [
      ['Magasin', activeStore],
      ['Période', period],
      ['Ventes', String(totalVentes)],
      ['Créances', String(resources.receivables.reduce((sum, article) => sum + Number(article.amount) - Number(article.paid), 0))],
    ]
    telechargerXlsx('rapport-stockmanager.xlsx', ['Indicateur', 'Valeur'], rapportRows)
    notify('Rapport Excel exporté', 'Les indicateurs comptables validés nécessitent une API.', 'info')
  }

  return (
    <div className="reports-page">
      <TitrePage
        title="Sales Report"
        description={dateDuJour}
        actions={(
          <>
            <Bouton variant="secondary" icon={<Printer />} onClick={() => window.print()}>Imprimer / PDF</Bouton>
            <Bouton variant="secondary" icon={<Download />} onClick={exporterRapport}>Exporter CSV</Bouton>
            <Bouton icon={<Download />} onClick={exporterExcel}>Exporter Excel</Bouton>
          </>
        )}
      />
      <div className="report-filters">
        <label>
          <span>Période</span>
          <select value={period} onChange={(event) => setPeriod(event.target.value)}>
            <option>Cette semaine</option>
            <option>30 derniers jours</option>
          </select>
        </label>
        <label>
          <span>Magasin</span>
          <select value={activeStore} onChange={(event) => setActiveStore(event.target.value)}>
            {!activeStore && <option value="" disabled>Choisir un magasin</option>}
            {autoriseStores.map((magasin) => <option key={magasin.id}>{String(magasin.name)}</option>)}
            {isOwner && <option>{TOUS_MAGASINS}</option>}
          </select>
        </label>
      </div>
      <div className="report-dashboard-layout">
        <div className="report-main-column">
          <section className="report-kpi-grid" aria-label="Sales overview">
            <KpiCard
              label="Total Sales"
              value={formaterArgent(totalVentes)}
              icon={WalletCards}
              variation={{ value: '12.8%', direction: 'positive' }}
              featured
            />
            <KpiCard
              label="Total Orders"
              value={resources.sales.length.toLocaleString('en-US')}
              icon={ShoppingCart}
              variation={{ value: '8.2%', direction: 'positive' }}
            />
            <KpiCard
              label="Total Visitors"
              value="24,562"
              icon={UsersRound}
              variation={{ value: '2.4%', direction: 'negative' }}
            />
            <KpiCard
              label="Total Products Sold"
              value="3,642"
              icon={PackageCheck}
              variation={{ value: '10.1%', direction: 'positive' }}
            />
          </section>
          <CustomerHabitsCard />
        </div>
        <aside className="report-side-column">
          <ProductStatisticCard
            distribution={stockRepartition}
            period={productPeriod}
            onPeriodChange={setProductPeriod}
          />
          <CustomerGrowthCard period={growthPeriod} onPeriodChange={setGrowthPeriod} />
        </aside>
      </div>
      <section className="report-note">
        <Eye aria-hidden="true" size={16} />
        <span>Customer habits, visitor totals, product sales and customer growth are illustrative sample data. Connect your analytics source to replace them with live figures.</span>
      </section>
    </div>
  )
}
