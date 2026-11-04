import { Download, Printer } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import Button from '../../components/common/Button'
import PageHeading from '../../components/common/PageHeading'
import { dashboardSales } from '../../data/demoData'
import { useApp } from '../../contexts/useApp'
import { formatMoney } from '../../utils/format'
import { downloadCsv, downloadXlsx } from '../../utils/spreadsheet'
import './Reports.css'

const stockDistribution = [
  { name: 'Matériaux', value: 42 },
  { name: 'Quincaillerie', value: 28 },
  { name: 'Peinture', value: 19 },
  { name: 'Autres', value: 11 },
]

const colors = ['#052659', '#5483b3', '#7da0c4', '#c1e8ff']

export default function Reports() {
  const { resources, notify } = useApp()
  const [period, setPeriod] = useState('Cette semaine')
  const [store, setStore] = useState('Tous les magasins')
  const rawData = period === 'Cette semaine'
    ? dashboardSales
    : dashboardSales.map((point, index) => ({ ...point, sales: Math.round(point.sales * (0.7 + index * 0.055)) }))
  const storeShare = store === 'Magasin Analakely' ? 0.48 : store === 'Dépôt Ivato' ? 0.31 : store === 'Magasin Toamasina' ? 0.21 : 1
  const data = rawData.map((item) => ({ ...item, sales: Math.round(item.sales * storeShare), purchases: Math.round(item.purchases * storeShare) }))
  const totalSales = useMemo(() => resources.sales
    .filter((item) => store === 'Tous les magasins' || item.store === store)
    .reduce((sum, item) => sum + Number(item.total), 0), [resources.sales, store])

  function exportReport() {
    const reportRows = [
      ['Magasin', store],
      ['Période', period],
      ['Ventes de démonstration', String(totalSales)],
      ['Créances de démonstration', String(resources.receivables.reduce((sum, item) => sum + Number(item.amount) - Number(item.paid), 0))],
    ]
    downloadCsv('rapport-stockmanager-demo.csv', ['Indicateur', 'Valeur'], reportRows)
    notify('Rapport exporté', 'Export CSV local de données de démonstration. Les exports PDF/Excel métier nécessitent une API.', 'info')
  }

  function exportExcel() {
    const reportRows = [
      ['Magasin', store],
      ['Période', period],
      ['Ventes de démonstration', String(totalSales)],
      ['Créances de démonstration', String(resources.receivables.reduce((sum, item) => sum + Number(item.amount) - Number(item.paid), 0))],
    ]
    downloadXlsx('rapport-stockmanager-demo.xlsx', ['Indicateur', 'Valeur'], reportRows)
    notify('Rapport Excel exporté', 'Classeur XLSX de démonstration. Les indicateurs comptables validés nécessitent une API.', 'info')
  }

  return (
    <div className="reports-page">
      <PageHeading eyebrow="Analyse d’activité" title="Rapports & statistiques" description="Suivez les ventes, les stocks et les crédits de vos magasins." actions={<><Button variant="secondary" icon={<Printer />} onClick={() => window.print()}>Imprimer / PDF</Button><Button variant="secondary" icon={<Download />} onClick={exportReport}>Exporter CSV</Button><Button icon={<Download />} onClick={exportExcel}>Exporter Excel</Button></>} />
      <div className="report-demo-banner"><span className="demo-dot" /> Données d’exemple — chiffres indicatifs, non issus du serveur.</div>
      <div className="report-filters">
        <label><span>Période</span><select value={period} onChange={(event) => setPeriod(event.target.value)}><option>Cette semaine</option><option>30 derniers jours</option></select></label>
        <label><span>Magasin</span><select value={store} onChange={(event) => setStore(event.target.value)}><option>Tous les magasins</option><option>Magasin Analakely</option><option>Dépôt Ivato</option><option>Magasin Toamasina</option></select></label>
      </div>
      <section className="report-summary">
        <article><span>Ventes (exemple)</span><strong>{formatMoney(totalSales)}</strong><small>Factures présentes dans la démo</small></article>
        <article><span>Articles suivis</span><strong>{resources.products.length}</strong><small>Références de démonstration</small></article>
        <article><span>Stock sous le seuil</span><strong>{resources.products.filter((item) => item.status !== 'Actif').length}</strong><small>À réapprovisionner ou vérifier</small></article>
        <article><span>Créances restantes</span><strong>{formatMoney(resources.receivables.reduce((sum, item) => sum + Number(item.amount) - Number(item.paid), 0))}</strong><small>Soldes de démonstration</small></article>
      </section>
      <section className="reports-charts">
        <article className="report-panel">
          <div className="report-panel-heading"><div><h2>Ventes et achats</h2><p>Montants en Ariary · {period.toLowerCase()}</p></div></div>
          <div className="report-chart report-chart--wide">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ left: -14, right: 8, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#edf1f5" strokeDasharray="3 3" />
                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#8390a0', fontSize: 10 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#9aa5b2', fontSize: 9 }} tickFormatter={(value: number) => `${value / 1000000}M`} />
                <Tooltip formatter={(value) => [formatMoney(Number(value)), '']} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 10 }} />
                <Bar dataKey="sales" name="Ventes" fill="#5483b3" radius={[4, 4, 0, 0]} />
                <Bar dataKey="purchases" name="Achats" fill="#c1e8ff" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>
        <article className="report-panel">
          <div className="report-panel-heading"><div><h2>Répartition du stock</h2><p>Par catégorie · quantités indicatives</p></div></div>
          <div className="report-chart report-chart--pie">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={stockDistribution} dataKey="value" nameKey="name" innerRadius={48} outerRadius={72} paddingAngle={3}>
                  {stockDistribution.map((item, index) => <Cell key={item.name} fill={colors[index]} />)}
                </Pie>
                <Tooltip formatter={(value) => [`${value}%`, 'Part']} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 9 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </article>
      </section>
      <section className="report-note"><strong>À propos des rapports</strong><span>Les marges, le coût moyen pondéré et les exports complets nécessitent des données validées et des endpoints de rapports côté Django. Aucun chiffre affiché ici ne représente une donnée comptable réelle.</span></section>
    </div>
  )
}
