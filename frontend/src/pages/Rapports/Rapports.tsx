import {
  CreditCard,
  Download,
  Printer,
  RefreshCw,
  ShoppingCart,
  UsersRound,
  WalletCards,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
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
import { apiClient } from '../../services/api'
import type { EnregistrementDemo } from '../../types'
import { formaterArgent, formaterDateEtHeure } from '../../utilitaires/formatage'
import { telechargerPdf } from '../../utilitaires/exportPdf'
import { telechargerXlsx } from '../../utilitaires/tableur'
import './Rapports.css'

type PeriodeRapport = '7jours' | '30jours' | '12mois'

type KpiCardProps = {
  label: string
  value: string
  detail: string
  icon: LucideIcon
  featured?: boolean
}

type VenteRapport = EnregistrementDemo & {
  total: number
  date: string
  status: string
  customer: string
  method: string
  store: string
}

type SyntheseMagasin = {
  store_id: number
  store_name: string
  sales_count?: number
  revenue?: number | string
  profit?: number | string
  expenses?: number | string
  purchases?: number | string
  stock_value?: number | string
  stock_products?: number
}

type SyntheseDepot = {
  name: string
  stock_products?: number
  quantity?: number | string
  purchases?: number | string
  stock_value?: number | string
}

const chartShades = [
  'var(--couleur-graphique-1)',
  'var(--couleur-graphique-2)',
  'var(--couleur-graphique-3)',
  'var(--couleur-graphique-4)',
  'var(--couleur-graphique-5)',
]

const periodLabels: Record<PeriodeRapport, string> = {
  '7jours': '7 derniers jours',
  '30jours': '30 derniers jours',
  '12mois': '12 derniers mois',
}

function KpiCard({ label, value, detail, icon: Icon, featured = false }: KpiCardProps) {
  return (
    <article className={`report-kpi-card${featured ? ' report-kpi-card--featured' : ''}`}>
      <div className="report-kpi-top">
        <span className="report-kpi-icon"><Icon aria-hidden="true" size={19} /></span>
      </div>
      <div className="report-kpi-copy">
        <span className="report-kpi-label">{label}</span>
        <strong className="report-kpi-value">{value}</strong>
        <span className="report-kpi-foot">{detail}</span>
      </div>
    </article>
  )
}

function analyserDate(valeur: unknown): Date | null {
  if (typeof valeur !== 'string' || !valeur) return null
  const date = new Date(valeur)
  return Number.isNaN(date.getTime()) ? null : date
}

function debutPeriode(periode: PeriodeRapport, reference: Date) {
  const debut = new Date(reference.getFullYear(), reference.getMonth(), reference.getDate())
  if (periode === '12mois') return new Date(debut.getFullYear(), debut.getMonth() - 11, 1)
  debut.setDate(debut.getDate() - (periode === '7jours' ? 6 : 29))
  return debut
}

function estVenteValidee(vente: VenteRapport) {
  const statut = vente.status.toLocaleLowerCase('fr')
  return statut === 'completed' || statut === 'payée' || statut === 'payee'
}

function traduireStatut(statut: string) {
  const traductions: Record<string, string> = {
    completed: 'Validée',
    draft: 'Brouillon',
    cancelled: 'Annulée',
    refunded: 'Remboursée',
  }
  return traductions[statut.toLocaleLowerCase('fr')] ?? statut
}

function formaterDate(valeur: string) {
  return formaterDateEtHeure(valeur)?.date ?? 'Date inconnue'
}

function creerSerieVentes(ventes: VenteRapport[], periode: PeriodeRapport, debut: Date, aujourdhui: Date) {
  const buckets = new Map<string, { key: string; label: string; total: number }>()

  if (periode === '12mois') {
    for (let index = 0; index < 12; index += 1) {
      const date = new Date(debut.getFullYear(), debut.getMonth() + index, 1)
      const key = `${date.getFullYear()}-${date.getMonth()}`
      buckets.set(key, {
        key,
        label: new Intl.DateTimeFormat('fr-FR', { month: 'short' }).format(date),
        total: 0,
      })
    }
  } else {
    for (const date = new Date(debut); date <= aujourdhui; date.setDate(date.getDate() + 1)) {
      const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
      buckets.set(key, {
        key,
        label: new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(date),
        total: 0,
      })
    }
  }

  for (const vente of ventes) {
    if (!estVenteValidee(vente)) continue
    const date = analyserDate(vente.date)
    if (!date) continue
    const key = periode === '12mois'
      ? `${date.getFullYear()}-${date.getMonth()}`
      : `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
    const bucket = buckets.get(key)
    if (bucket) bucket.total += Number(vente.total) || 0
  }

  return [...buckets.values()]
}

function CarteEvolutionVentes({ data }: { data: { key: string; label: string; total: number }[] }) {
  return (
    <article className="report-panel report-habits-card">
      <div className="report-panel-heading">
        <div>
          <h2>Évolution du chiffre d’affaires</h2>
          <p>Montant des ventes validées selon la période sélectionnée</p>
        </div>
      </div>
      <div className="report-habits-legend" aria-label="Légende du graphique">
        <span><i className="report-legend-dot report-legend-dot--dark" />Chiffre d’affaires</span>
      </div>
      <div className="report-chart report-chart--habits">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -18 }}>
            <CartesianGrid vertical={false} stroke="var(--couleur-bordure)" strokeDasharray="4 6" />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              interval={data.length > 14 ? 4 : 0}
              tick={{ fill: 'var(--couleur-estompee)', fontSize: 10 }}
              dy={8}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tickFormatter={(value: number) => new Intl.NumberFormat('fr-FR', {
                notation: 'compact',
                maximumFractionDigits: 1,
              }).format(value)}
              tick={{ fill: 'var(--couleur-estompee)', fontSize: 10 }}
            />
            <Tooltip
              formatter={(value) => [formaterArgent(Number(value)), 'Chiffre d’affaires']}
              labelFormatter={(label) => String(label)}
              contentStyle={{
                background: 'var(--couleur-fond)',
                border: '1px solid var(--couleur-bordure)',
                borderRadius: 'var(--rayon-moyen)',
                boxShadow: 'var(--ombre-carte)',
              }}
            />
            <Bar dataKey="total" name="Chiffre d’affaires" fill="var(--couleur-accent)" radius={[6, 6, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </article>
  )
}

function CarteModesPaiement({ distribution }: { distribution: { name: string; total: number }[] }) {
  const total = distribution.reduce((sum, item) => sum + item.total, 0)

  return (
    <article className="report-panel report-product-card">
      <div className="report-panel-heading">
        <div>
          <h2>Ventes par mode de paiement</h2>
          <p>Répartition du chiffre d’affaires validé</p>
        </div>
      </div>
      <div className="report-chart report-chart--pie">
        {distribution.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={distribution} dataKey="total" nameKey="name" outerRadius="88%" paddingAngle={2}>
                {distribution.map((item, index) => (
                  <Cell key={item.name} fill={chartShades[index % chartShades.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(value) => [formaterArgent(Number(value)), 'Montant']} />
            </PieChart>
          </ResponsiveContainer>
        ) : (
          <div className="report-chart-empty">Aucune vente validée sur cette période.</div>
        )}
      </div>
      <ul className="report-category-list">
        {distribution.map((item, index) => (
          <li key={item.name}>
            <span className="report-category-name">
              <i style={{ background: chartShades[index % chartShades.length] }} />
              {item.name}
            </span>
            <strong>{total > 0 ? `${Math.round((item.total / total) * 100)} %` : '0 %'}</strong>
            <span className="report-kpi-foot">{formaterArgent(item.total)}</span>
          </li>
        ))}
      </ul>
    </article>
  )
}

export default function Rapports() {
  const { resources, activeStore, setActiveStore, currentAccount, isOwner, notify, refreshSalesData, hasPermission, companyName } = useApp()
  const navigate = useNavigate()
  const canViewSales = hasPermission('Rapports de ventes')
  const canViewStock = hasPermission('Rapports de stock')
  const canViewFinancial = hasPermission('Rapports financiers')
  const canViewCosts = hasPermission('Voir prix d’achat et marges')
  const [period, setPeriod] = useState<PeriodeRapport>('7jours')
  const [refreshingSales, setRefreshingSales] = useState(false)
  const [salesLoadState, setSalesLoadState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [syntheseResult, setSyntheseResult] = useState<{
    key: string
    rows: SyntheseMagasin[]
    centralWarehouse: SyntheseDepot | null
    error: boolean
  } | null>(null)
  useEffect(() => {
    let active = true
    void refreshSalesData(true).then((success) => {
      if (active) setSalesLoadState(success ? 'ready' : 'error')
    })
    return () => { active = false }
  }, [refreshSalesData])
  const attribueMagasinIds = String(currentAccount.storeIds ?? '').split(',').filter(Boolean)
  const autoriseStores = resources.stores.filter((magasin) => (
    magasin.status === 'Actif' && (isOwner || attribueMagasinIds.includes(magasin.id))
  ))
  const aujourdhui = useMemo(() => new Date(), [])
  const debut = useMemo(() => debutPeriode(period, aujourdhui), [aujourdhui, period])
  const rapportFrom = useMemo(() => debut.toISOString(), [debut])
  const rapportTo = useMemo(() => {
    const fin = new Date(aujourdhui.getFullYear(), aujourdhui.getMonth(), aujourdhui.getDate(), 23, 59, 59, 999)
    return fin.toISOString()
  }, [aujourdhui])
  const selectedStoreId = resources.stores.find((store) => store.name === activeStore)?.id
  const syntheseRequestKey = `${activeStore}|${selectedStoreId ?? ''}|${rapportFrom}|${rapportTo}`
  const syntheseMagasins = syntheseResult?.key === syntheseRequestKey ? syntheseResult.rows : []
  const syntheseDepot = syntheseResult?.key === syntheseRequestKey ? syntheseResult.centralWarehouse : null
  const syntheseMagasinsLoadState = syntheseResult?.key !== syntheseRequestKey
    ? 'loading'
    : syntheseResult.error ? 'error' : 'ready'
  useEffect(() => {
    let active = true
    apiClient.get<{ stores: SyntheseMagasin[]; central_warehouse?: SyntheseDepot | null }>('/reports/store-summary/', {
      params: {
        from: rapportFrom,
        to: rapportTo,
        ...(activeStore === TOUS_MAGASINS ? {} : selectedStoreId ? { store: String(selectedStoreId) } : {}),
      },
    }).then(({ data }) => {
      if (!active) return
      setSyntheseResult({
        key: syntheseRequestKey,
        rows: data.stores.map((store) => ({
          ...store,
          sales_count: Number(store.sales_count ?? 0),
          revenue: Number(store.revenue ?? 0),
          profit: Number(store.profit ?? 0),
          expenses: Number(store.expenses ?? 0),
          purchases: Number(store.purchases ?? 0),
          stock_value: Number(store.stock_value ?? 0),
          stock_products: Number(store.stock_products ?? 0),
        })),
        centralWarehouse: data.central_warehouse ?? null,
        error: false,
      })
    }).catch(() => {
      if (active) setSyntheseResult({ key: syntheseRequestKey, rows: [], centralWarehouse: null, error: true })
    })
    return () => { active = false }
  }, [activeStore, rapportFrom, rapportTo, selectedStoreId, syntheseRequestKey])
  const ventesPeriode = resources.sales
    .map((vente): VenteRapport => ({
      ...vente,
      total: Number(vente.total) || 0,
      date: String(vente.date ?? ''),
      status: String(vente.status ?? ''),
      customer: String(vente.customer ?? ''),
      method: String(vente.method ?? ''),
      store: String(vente.store ?? ''),
    }))
    .filter((vente) => {
      const date = analyserDate(vente.date)
      return date !== null && date >= debut && date <= aujourdhui
    })
  const ventesValidees = ventesPeriode.filter(estVenteValidee)
  const chiffreAffaires = ventesValidees.reduce((sum, vente) => sum + vente.total, 0)
  const clientsServis = new Set(ventesValidees
    .map((vente) => vente.customer.trim())
    .filter((client) => client && client.toLocaleLowerCase('fr') !== 'client comptoir'))
  const evolutionVentes = creerSerieVentes(ventesPeriode, period, debut, aujourdhui)
  const modesPaiement = [...ventesValidees.reduce((totaux, vente) => {
    const mode = vente.method || 'Non renseigné'
    totaux.set(mode, (totaux.get(mode) ?? 0) + vente.total)
    return totaux
  }, new Map<string, number>())]
    .map(([name, total]) => ({ name, total }))
    .sort((a, b) => b.total - a.total)
  const totauxMagasins = syntheseMagasins.reduce((totaux, magasin) => ({
    sales_count: totaux.sales_count + Number(magasin.sales_count ?? 0),
    revenue: totaux.revenue + Number(magasin.revenue ?? 0),
    profit: totaux.profit + Number(magasin.profit ?? 0),
    expenses: totaux.expenses + Number(magasin.expenses ?? 0),
    purchases: totaux.purchases + Number(magasin.purchases ?? 0),
    stock_value: totaux.stock_value + Number(magasin.stock_value ?? 0),
    stock_products: totaux.stock_products + Number(magasin.stock_products ?? 0),
  }), { sales_count: 0, revenue: 0, profit: 0, expenses: 0, purchases: 0, stock_value: 0, stock_products: 0 })
  if (activeStore === TOUS_MAGASINS && syntheseDepot) {
    totauxMagasins.purchases += Number(syntheseDepot.purchases ?? 0)
    totauxMagasins.stock_value += Number(syntheseDepot.stock_value ?? 0)
    totauxMagasins.stock_products += Number(syntheseDepot.stock_products ?? 0)
  }
  const dateDuJour = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(aujourdhui)
  const periodeDetaillee = `${formaterDate(debut.toISOString())} au ${formaterDate(aujourdhui.toISOString())}`
  const totalVentesPeriode = ventesPeriode.reduce((total, vente) => total + vente.total, 0)

  function exporterPdf() {
    const entete = ['Date', 'Heure', 'Numéro de vente', 'Magasin', 'Client', 'Mode de paiement', 'Statut', 'Montant']
    const lignes = ventesPeriode.map((vente) => [
      formaterDate(vente.date),
      formaterDateEtHeure(vente.date)?.heure ?? '—',
      vente.id,
      vente.store,
      vente.customer,
      vente.method || 'Non renseigné',
      traduireStatut(vente.status),
      formaterArgent(vente.total),
    ])
    telechargerPdf({
      filename: 'rapport-des-ventes',
      title: 'Rapport des ventes',
      companyName,
      subtitle: `Synthèse des ventes du ${periodLabels[period].toLocaleLowerCase('fr')}.`,
      headers: entete,
      rows: lignes,
      metadata: [
        ['Période', periodLabels[period]],
        ['Magasin', activeStore || 'Non sélectionné'],
        ['Ventes validées', String(ventesValidees.length)],
        ['Chiffre d’affaires', formaterArgent(chiffreAffaires)],
      ],
    })
    notify('Rapport PDF exporté', `${lignes.length} vente(s) de la période ont été exportées.`, 'success')
  }

  function exporterExcel() {
    const entete = ['Date', 'Heure', 'Numéro de vente', 'Magasin', 'Client', 'Mode de paiement', 'Statut', 'Montant']
    const lignes = ventesPeriode.map((vente) => [
      formaterDate(vente.date),
      formaterDateEtHeure(vente.date)?.heure ?? '—',
      vente.id,
      vente.store,
      vente.customer,
      vente.method || 'Non renseigné',
      traduireStatut(vente.status),
      String(vente.total),
    ])
    telechargerXlsx('rapport-des-ventes.xlsx', entete, lignes)
    notify('Rapport exporté', `${lignes.length} vente(s) de la période ont été exportées vers Excel.`, 'success')
  }

  async function actualiserVentes() {
    if (refreshingSales) return
    setRefreshingSales(true)
    try {
      const success = await refreshSalesData()
      setSalesLoadState(success ? 'ready' : 'error')
    } finally {
      setRefreshingSales(false)
    }
  }

  function imprimerRapportA4() {
    let stylePage = document.querySelector<HTMLStyleElement>('#report-page-size')
    if (!stylePage) {
      stylePage = document.createElement('style')
      stylePage.id = 'report-page-size'
      document.head.append(stylePage)
    }
    stylePage.textContent = '@page { size: A4 landscape; margin: 12mm; }'
    window.print()
  }

  return (
    <div className="reports-page">
      <TitrePage
        eyebrow="Analyse commerciale"
        title="Rapport des ventes"
        description={dateDuJour}
        actions={(
          <>
            <Bouton variant="secondary" icon={<RefreshCw />} onClick={() => void actualiserVentes()} disabled={refreshingSales}>
              {refreshingSales ? 'Actualisation…' : 'Actualiser'}
            </Bouton>
            <Bouton variant="secondary" icon={<Download />} onClick={exporterPdf}>Exporter en PDF</Bouton>
            <Bouton icon={<Download />} onClick={exporterExcel}>Exporter Excel</Bouton>
            <Bouton icon={<Printer />} onClick={imprimerRapportA4}>Imprimer le rapport A4</Bouton>
          </>
        )}
      />
      <div className="report-filters">
        <label>
          <span>Période</span>
          <select value={period} onChange={(event) => setPeriod(event.target.value as PeriodeRapport)}>
            {(Object.entries(periodLabels) as [PeriodeRapport, string][]).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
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
      {salesLoadState === 'loading' && <p className="report-load-message" role="status">Chargement des ventes du rapport…</p>}
      {salesLoadState === 'error' && <p className="report-load-message report-load-message--error" role="alert">Impossible de charger les ventes depuis le serveur. Cliquez sur « Actualiser » pour réessayer.</p>}
      <div className="report-dashboard-layout">
        <div className="report-main-column">
          <section className="report-kpi-grid" aria-label="Indicateurs des ventes">
            <KpiCard
              label="Chiffre d’affaires"
              value={formaterArgent(chiffreAffaires)}
              detail="Ventes validées sur la période"
              icon={WalletCards}
              featured
            />
            <KpiCard
              label="Ventes validées"
              value={ventesValidees.length.toLocaleString('fr-FR')}
              detail="Nombre de tickets validés"
              icon={ShoppingCart}
            />
            <KpiCard
              label="Panier moyen"
              value={formaterArgent(ventesValidees.length > 0 ? chiffreAffaires / ventesValidees.length : 0)}
              detail="Chiffre d’affaires par vente"
              icon={CreditCard}
            />
            <KpiCard
              label="Clients servis"
              value={clientsServis.size.toLocaleString('fr-FR')}
              detail="Clients identifiés, hors comptoir"
              icon={UsersRound}
            />
          </section>
          <CarteEvolutionVentes data={evolutionVentes} />
        </div>
        <aside className="report-side-column">
          <CarteModesPaiement distribution={modesPaiement} />
          <section className="report-note">
            <span>Les indicateurs et graphiques sont calculés à partir des ventes validées de la période sélectionnée.</span>
          </section>
        </aside>
      </div>
      <section className="report-store-summary" aria-label="Comparaison des résultats par magasin">
        <div className="report-store-summary-heading">
          <div><h2>Résultats par magasin</h2><p>Ventes, dépenses, achats et valeur du stock pour la période sélectionnée.</p></div>
        </div>
        {syntheseMagasinsLoadState === 'loading' && <p className="report-load-message" role="status">Chargement des résultats par magasin…</p>}
        {syntheseMagasinsLoadState === 'error' && <p className="report-load-message report-load-message--error" role="alert">Impossible de charger la comparaison des magasins. Vérifiez vos droits et réessayez.</p>}
        {syntheseMagasinsLoadState === 'ready' && syntheseMagasins.length === 0 && <p className="report-load-message">Aucun magasin accessible pour cette vue.</p>}
        {syntheseMagasinsLoadState === 'ready' && syntheseMagasins.length > 0 && (
          <div className="report-store-summary-table-wrap">
            <table className="report-store-summary-table">
              <thead><tr>
                <th>Magasin</th>
                {canViewSales && <><th>Ventes</th><th>Chiffre d’affaires</th></>}
                {canViewSales && canViewCosts && <th>Bénéfice</th>}
                {canViewFinancial && <><th>Dépenses</th><th>Achats reçus</th></>}
                {canViewStock && canViewCosts && <th>Valeur du stock</th>}
                {canViewStock && <th>Références en stock</th>}
              </tr></thead>
              <tbody>
                {syntheseMagasins.map((magasin) => <tr key={magasin.store_id}>
                  <th scope="row">{magasin.store_name}</th>
                  {canViewSales && <><td>{Number(magasin.sales_count ?? 0).toLocaleString('fr-FR')}</td><td>{formaterArgent(Number(magasin.revenue ?? 0))}</td></>}
                  {canViewSales && canViewCosts && <td>{formaterArgent(Number(magasin.profit ?? 0))}</td>}
                  {canViewFinancial && <><td>{formaterArgent(Number(magasin.expenses ?? 0))}</td><td>{formaterArgent(Number(magasin.purchases ?? 0))}</td></>}
                  {canViewStock && canViewCosts && <td>{formaterArgent(Number(magasin.stock_value ?? 0))}</td>}
                  {canViewStock && <td>{Number(magasin.stock_products ?? 0).toLocaleString('fr-FR')}</td>}
                </tr>)}
                {syntheseDepot && <tr className="report-central-warehouse-row">
                  <th scope="row">{syntheseDepot.name}</th>
                  {canViewSales && <><td>—</td><td>—</td></>}
                  {canViewSales && canViewCosts && <td>—</td>}
                  {canViewFinancial && <><td>—</td><td>{formaterArgent(Number(syntheseDepot.purchases ?? 0))}</td></>}
                  {canViewStock && canViewCosts && <td>{syntheseDepot.stock_value === undefined ? '—' : formaterArgent(Number(syntheseDepot.stock_value))}</td>}
                  {canViewStock && <td>{Number(syntheseDepot.stock_products ?? 0).toLocaleString('fr-FR')}</td>}
                </tr>}
              </tbody>
              {activeStore === TOUS_MAGASINS && <tfoot><tr>
                <th scope="row">Total entreprise</th>
                {canViewSales && <><td>{totauxMagasins.sales_count.toLocaleString('fr-FR')}</td><td>{formaterArgent(totauxMagasins.revenue)}</td></>}
                {canViewSales && canViewCosts && <td>{formaterArgent(totauxMagasins.profit)}</td>}
                {canViewFinancial && <><td>{formaterArgent(totauxMagasins.expenses)}</td><td>{formaterArgent(totauxMagasins.purchases)}</td></>}
                {canViewStock && canViewCosts && <td>{formaterArgent(totauxMagasins.stock_value)}</td>}
                {canViewStock && <td>{totauxMagasins.stock_products.toLocaleString('fr-FR')}</td>}
              </tr></tfoot>}
            </table>
          </div>
        )}
      </section>
      <section className="report-print-document" aria-label="Document A4 du rapport">
        <header className="report-print-header">
          <div>
            <span>Rapport personnalisé</span>
            <h2>{companyName}</h2>
            <p>Rapport des ventes</p>
          </div>
          <dl>
            <div><dt>Période</dt><dd>{periodLabels[period]} · {periodeDetaillee}</dd></div>
            <div><dt>Magasin</dt><dd>{activeStore || 'Non sélectionné'}</dd></div>
            <div><dt>Préparé par</dt><dd>{String(currentAccount.name ?? 'Utilisateur')}</dd></div>
            <div><dt>Édité le</dt><dd>{dateDuJour}</dd></div>
          </dl>
        </header>

        <section className="report-print-summary" aria-label="Synthèse du rapport">
          <article><span>Chiffre d’affaires</span><strong>{formaterArgent(chiffreAffaires)}</strong><small>Ventes validées</small></article>
          <article><span>Ventes validées</span><strong>{ventesValidees.length.toLocaleString('fr-FR')}</strong><small>Tickets validés</small></article>
          <article><span>Panier moyen</span><strong>{formaterArgent(ventesValidees.length > 0 ? chiffreAffaires / ventesValidees.length : 0)}</strong><small>Par vente validée</small></article>
          <article><span>Clients servis</span><strong>{clientsServis.size.toLocaleString('fr-FR')}</strong><small>Clients identifiés</small></article>
        </section>

        <section className="report-print-modes" aria-label="Répartition des paiements">
          <h3>Modes de paiement</h3>
          {modesPaiement.length > 0 ? (
            <table>
              <thead><tr><th>Mode</th><th>Montant</th><th>Part</th></tr></thead>
              <tbody>{modesPaiement.map((mode) => (
                <tr key={mode.name}>
                  <td>{mode.name}</td>
                  <td>{formaterArgent(mode.total)}</td>
                  <td>{chiffreAffaires > 0 ? `${Math.round((mode.total / chiffreAffaires) * 100)} %` : '0 %'}</td>
                </tr>
              ))}</tbody>
            </table>
          ) : <p>Aucun paiement enregistré pour cette période.</p>}
        </section>

        <section className="report-print-stores" aria-label="Synthèse par magasin">
          <h3>Résultats par magasin</h3>
          {syntheseMagasins.length > 0 ? (
            <table>
              <thead><tr><th>Magasin</th><th>Ventes</th><th>Chiffre d’affaires</th><th>Bénéfice</th><th>Dépenses</th><th>Achats</th></tr></thead>
              <tbody>{syntheseMagasins.map((magasin) => (
                <tr key={magasin.store_id}>
                  <td>{magasin.store_name}</td>
                  <td>{Number(magasin.sales_count ?? 0).toLocaleString('fr-FR')}</td>
                  <td>{formaterArgent(Number(magasin.revenue ?? 0))}</td>
                  <td>{canViewCosts ? formaterArgent(Number(magasin.profit ?? 0)) : '—'}</td>
                  <td>{canViewFinancial ? formaterArgent(Number(magasin.expenses ?? 0)) : '—'}</td>
                  <td>{canViewFinancial ? formaterArgent(Number(magasin.purchases ?? 0)) : '—'}</td>
                </tr>
              ))}</tbody>
            </table>
          ) : <p>Aucune synthèse disponible pour cette vue.</p>}
        </section>

        <section className="report-print-details" aria-label="Détail des ventes">
          <div className="report-print-details-heading">
            <div><h2>Détail des ventes</h2><p>Liste complète des ventes enregistrées pour la période sélectionnée.</p></div>
            <strong>{ventesPeriode.length.toLocaleString('fr-FR')} vente(s)</strong>
          </div>
          {ventesPeriode.length > 0 ? (
            <table className="report-print-details-table">
              <thead><tr><th>Date</th><th>Heure</th><th>N° vente</th><th>Magasin</th><th>Client</th><th>Paiement</th><th>Statut</th><th>Montant</th><th>Action</th></tr></thead>
              <tbody>{ventesPeriode.map((vente) => (
                <tr key={vente.id}>
                  <td>{formaterDate(vente.date)}</td>
                  <td>{formaterDateEtHeure(vente.date)?.heure ?? '—'}</td>
                  <td>{vente.id}</td>
                  <td>{vente.store || '—'}</td>
                  <td>{vente.customer || 'Client comptoir'}</td>
                  <td>{vente.method || 'Non renseigné'}</td>
                  <td>{traduireStatut(vente.status)}</td>
                  <td>{formaterArgent(vente.total)}</td>
                  <td><Bouton size="small" variant="secondary" onClick={() => navigate(`/details/sales/${vente.id}`, {
                    state: {
                      record: vente,
                      title: `Vente ${vente.id}`,
                      description: 'Détail de la vente depuis le rapport.',
                      fields: Object.keys(vente).filter((key) => key !== 'id').map((key) => ({ key, label: key.replace(/_/g, ' ') })),
                      backTo: '/reports',
                    },
                  })}>Détail</Bouton></td>
                </tr>
              ))}</tbody>
              <tfoot><tr><th colSpan={7}>Total des ventes affichées</th><td>{formaterArgent(totalVentesPeriode)}</td><td /></tr></tfoot>
            </table>
          ) : <p className="report-print-details-empty">Aucune vente enregistrée pour cette période.</p>}
        </section>
      </section>
    </div>
  )
}
