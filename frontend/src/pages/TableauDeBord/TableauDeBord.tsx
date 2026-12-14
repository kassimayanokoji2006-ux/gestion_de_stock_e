import {
  ArrowRight,
  ArrowUpRight,
  Boxes,
  CircleDollarSign,
  ClipboardCheck,
  CreditCard,
  Package,
  ShoppingCart,
  TrendingUp,
  Truck,
  Users,
  Wallet,
  Warehouse,
  type LucideIcon,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Link, useNavigate } from 'react-router-dom'
import { useEffect, useState, type ChangeEvent } from 'react'
import TitrePage from '../../composants/commun/TitrePage'
import CarteStatistique from '../../composants/commun/CarteStatistique'
import BadgeStatut from '../../composants/commun/BadgeStatut'
import Bouton from '../../composants/commun/Bouton'
import FenetreModale from '../../composants/commun/FenetreModale'
import { TOUS_MAGASINS } from '../../donnees/donneesDemo'
import type { EnregistrementDemo } from '../../types'
import { useApp } from '../../contextes/utiliserApplication'
import { apiClient } from '../../services/api'
import { formaterArgent, formaterDateEtHeure, formaterQuantite } from '../../utilitaires/formatage'
import { obtenirStatutStock } from '../../utilitaires/statutStock'
import './TableauDeBord.css'

const graphiqueColors = [
  'var(--couleur-graphique-1)',
  'var(--couleur-graphique-2)',
  'var(--couleur-graphique-3)',
  'var(--couleur-graphique-4)',
  'var(--couleur-graphique-5)',
]

const periodeOptions = [
  { value: 'today', label: "Aujourd'hui" },
  { value: '7days', label: '7 derniers jours' },
  { value: '30days', label: '30 derniers jours' },
  { value: '90days', label: '90 derniers jours' },
  { value: 'month', label: 'Ce mois' },
] as const

type PeriodeTableauDeBord = (typeof periodeOptions)[number]['value']
type DetailTableauDeBord = 'sales' | 'purchases' | 'customers' | 'stock' | 'receivables' | 'cash'
function dateApi(date: Date, endOfDay = false) {
  const boundary = new Date(
    date.getFullYear(), date.getMonth(), date.getDate(),
    endOfDay ? 23 : 0, endOfDay ? 59 : 0, endOfDay ? 59 : 0, endOfDay ? 999 : 0,
  )
  return boundary.toISOString()
}

type VueRepartition = 'inventory' | 'stores'

type LigneDetailTableauDeBord = {
  id: string
  title: string
  subtitle: string
  value?: string
  status?: string
  module: string
  record: object
}

type RecentActivite = {
  id: string
  kind: 'sale' | 'purchase' | 'stock' | 'activity'
  icon: LucideIcon
  title: string
  description: string
  date: string
  timestamp: number
  amount?: number
}

function analyserEnregistrementDate(valeur: unknown, referenceDate = new Date()): Date | null {
  if (typeof valeur !== 'string') return null

  const relatifDate = valeur.match(/^(aujourd'hui|aujourd’hui|hier)(?:,\s*(\d{1,2}):(\d{2}))?$/i)
  if (relatifDate) {
    const date = debutOfJour(referenceDate)
    if (relatifDate[1].toLocaleLowerCase('fr') === 'hier') date.setDate(date.getDate() - 1)
    date.setHours(Number(relatifDate[2] ?? 0), Number(relatifDate[3] ?? 0))
    return date
  }

  const isoDate = valeur.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (isoDate) {
    const date = new Date(Number(isoDate[1]), Number(isoDate[2]) - 1, Number(isoDate[3]))
    return Number.isNaN(date.getTime()) ? null : date
  }

  const localDate = valeur.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,\s*(\d{1,2}):(\d{2}))?/)
  if (localDate) {
    const date = new Date(
      Number(localDate[3]),
      Number(localDate[2]) - 1,
      Number(localDate[1]),
      Number(localDate[4] ?? 0),
      Number(localDate[5] ?? 0),
    )
    return Number.isNaN(date.getTime()) ? null : date
  }

  const timestamp = Date.parse(valeur)
  return Number.isNaN(timestamp) ? null : new Date(timestamp)
}

function debutOfJour(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function periodeDebut(periode: PeriodeTableauDeBord, aujourdhui: Date) {
  if (periode === 'today') return aujourdhui
  if (periode === 'month') return new Date(aujourdhui.getFullYear(), aujourdhui.getMonth(), 1)

  const debut = new Date(aujourdhui)
  const nombreJours = periode === '7days' ? 6 : periode === '30days' ? 29 : 89
  debut.setDate(debut.getDate() - nombreJours)
  return debut
}

function calculerTendance(valeurActuelle: number, valeurPrecedente: number) {
  if (valeurPrecedente <= 0) return undefined
  const variation = ((valeurActuelle - valeurPrecedente) / valeurPrecedente) * 100
  return `${variation > 0 ? '+' : ''}${Math.round(variation)} %`
}

function dateCle(date: Date) {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
}

function obtenirPeriodeGraphiqueDonnees(
  ventes: EnregistrementDemo[],
  achats: EnregistrementDemo[],
  periode: PeriodeTableauDeBord,
  aujourdhui: Date,
) {
  const debut = periodeDebut(periode, aujourdhui)
  const buckets = new Map<string, { date: Date; sales: number; purchases: number }>()

  for (const date = new Date(debut); date <= aujourdhui; date.setDate(date.getDate() + 1)) {
    buckets.set(dateCle(date), { date: new Date(date), sales: 0, purchases: 0 })
  }

  for (const vente of ventes) {
    const date = analyserEnregistrementDate(vente.date)
    if (!date) continue
    const bucket = buckets.get(dateCle(date))
    if (bucket) bucket.sales += Number(vente.total) || 0
  }

  for (const achat of achats) {
    const date = analyserEnregistrementDate(achat.date)
    if (!date) continue
    const bucket = buckets.get(dateCle(date))
    if (bucket) bucket.purchases += Number(achat.amount) || 0
  }

  return [...buckets.values()].map((bucket) => ({
    ...bucket,
    label: periode === 'today'
      ? "Aujourd'hui"
      : new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(bucket.date),
  }))
}

function ListeDetailTableauDeBord({ rows, emptyMessage, onSelect }: { rows: LigneDetailTableauDeBord[]; emptyMessage: string; onSelect: (row: LigneDetailTableauDeBord) => void }) {
  if (rows.length === 0) return <p className="dashboard-detail-empty">{emptyMessage}</p>

  return (
    <div className="dashboard-detail-list">
      {rows.map((ligne) => (
        <button type="button" className="dashboard-detail-row" key={ligne.id} onClick={() => onSelect(ligne)}>
          <span>
            <strong>{ligne.title}</strong>
            <small>{ligne.subtitle}</small>
          </span>
          <span className="dashboard-detail-value">
            {ligne.value && <span>{ligne.value}</span>}
            {ligne.status && <BadgeStatut status={ligne.status} />}
          </span>
        </button>
      ))}
    </div>
  )
}

export default function TableauDeBord() {
  const {
    resources,
    companyResources,
    activeStore,
    setActiveStore,
    isOwner,
    cashSessionOpen,
    openCashSessionCount,
    openCashStores,
    currentAccount,
    hasPermission,
  } = useApp()
  const navigate = useNavigate()
  const [period, setPeriod] = useState<PeriodeTableauDeBord>('7days')
  const [distributionView, setDistributionView] = useState<VueRepartition>('inventory')
  const [detail, setDetail] = useState<DetailTableauDeBord | null>(null)
  const [dashboardStats, setDashboardStats] = useState<{
    count: number
    revenue: number
    profit: number
    topProducts: { product_name_snapshot: string; quantity: number }[]
  } | null>(null)
  const [centralWarehouseStats, setCentralWarehouseStats] = useState<{
    quantity: number
    product_count: number
    in_transit_quantity: number
    stock_value?: number
  } | null>(null)

  const maintenant = new Date()
  const aujourdhui = debutOfJour(maintenant)
  const debut = periodeDebut(period, aujourdhui)
  const dashboardStartDate = dateApi(debut)
  const dashboardEndDate = dateApi(aujourdhui, true)
  const tableauDeBordMagasin = activeStore
  const storeIdForStats = (isOwner && tableauDeBordMagasin === TOUS_MAGASINS
    ? undefined
    : [...companyResources.stores, ...resources.stores].find((store) => store.name === tableauDeBordMagasin)?.id)
  useEffect(() => {
    if (!hasPermission('Statistiques des ventes')) return
    let active = true
    apiClient.get<{
      count: number
      revenue: string | number
      profit?: string | number
      top_products: { product_name_snapshot: string; quantity: string | number }[]
    }>('/sales/stats/', {
      params: { from: dashboardStartDate, to: dashboardEndDate, ...(storeIdForStats ? { store: String(storeIdForStats) } : {}) },
    }).then(({ data }) => {
      if (active) setDashboardStats({
        count: data.count,
        revenue: Number(data.revenue),
        profit: Number(data.profit ?? 0),
        topProducts: data.top_products.map((product) => ({ ...product, quantity: Number(product.quantity) })),
      })
    }).catch(() => { if (active) setDashboardStats(null) })
    return () => { active = false }
  }, [hasPermission, dashboardStartDate, dashboardEndDate, storeIdForStats])
  useEffect(() => {
    if (!hasPermission('Consulter le dépôt central')) return
    let active = true
    apiClient.get<{
      quantity: string | number
      product_count: number
      in_transit_quantity: string | number
      stock_value?: string | number
    }>('/central-warehouse/').then(({ data }) => {
      if (active) setCentralWarehouseStats({
        quantity: Number(data.quantity),
        product_count: Number(data.product_count),
        in_transit_quantity: Number(data.in_transit_quantity),
        ...(data.stock_value === undefined ? {} : { stock_value: Number(data.stock_value) }),
      })
    }).catch(() => { if (active) setCentralWarehouseStats(null) })
    return () => { active = false }
  }, [hasPermission])
  const tableauDeBordScope = isOwner && tableauDeBordMagasin === TOUS_MAGASINS
    ? 'toute votre entreprise'
    : tableauDeBordMagasin || 'votre compte'
  const scopeRecords = (records: EnregistrementDemo[]) => !isOwner || tableauDeBordMagasin === TOUS_MAGASINS
    ? records
    : records.filter((enregistrement) => enregistrement.store === tableauDeBordMagasin)
  const tableauDeBordStores = isOwner ? companyResources.stores : resources.stores
  const ventes = scopeRecords(isOwner ? companyResources.sales : resources.sales)
    .filter((vente) => !['Annulée', 'cancelled', 'Remboursée', 'refunded'].includes(String(vente.status)))
  const achats = scopeRecords(isOwner ? companyResources.purchases : resources.purchases)
  const customers = scopeRecords(isOwner ? companyResources.customers : resources.customers)
  const suppliers = scopeRecords(isOwner ? companyResources.suppliers : resources.suppliers)
  const products = scopeRecords(isOwner ? companyResources.products : resources.products)
  const receivables = scopeRecords(isOwner ? companyResources.receivables : resources.receivables)
  const stockMovements = scopeRecords(isOwner ? companyResources.stock : resources.stock)
  const activiteRecords = scopeRecords(isOwner ? companyResources.activity : resources.activity)
  const payments = scopeRecords(isOwner ? companyResources.payments : resources.payments)
  const periodeVentes = ventes.filter((vente) => {
    const date = analyserEnregistrementDate(vente.date)
    return date !== null && debutOfJour(date) >= debut && debutOfJour(date) <= aujourdhui
  })
  const nombreJoursPeriode = Math.round((aujourdhui.getTime() - debut.getTime()) / 86_400_000) + 1
  const debutPeriodePrecedente = new Date(debut)
  debutPeriodePrecedente.setDate(debutPeriodePrecedente.getDate() - nombreJoursPeriode)
  const ventesPeriodePrecedente = ventes.filter((vente) => {
    const date = analyserEnregistrementDate(vente.date)
    return date !== null && debutOfJour(date) >= debutPeriodePrecedente && debutOfJour(date) < debut
  })
  const periodeAchats = achats.filter((achat) => {
    const date = analyserEnregistrementDate(achat.date)
    return date !== null && debutOfJour(date) >= debut && debutOfJour(date) <= aujourdhui
  })
  const ventesTotal = periodeVentes.reduce((sum, vente) => sum + (Number(vente.total) || 0), 0)
  const ventesPrecedentesTotal = ventesPeriodePrecedente.reduce((sum, vente) => sum + (Number(vente.total) || 0), 0)
  const achatTotal = periodeAchats.reduce((sum, achat) => sum + (Number(achat.amount) || 0), 0)
  const clientSolde = customers.reduce((sum, client) => sum + (Number(client.balance) || 0), 0)
  const inventaireTotal = products.reduce((sum, produit) => sum + (Number(produit.stock) || 0), 0)
  const inventaireValeur = products.reduce(
    (sum, produit) => sum + (Number(produit.stock) || 0) * (Number(produit.price) || 0),
    0,
  )
  const receivablesTotal = receivables.reduce(
    (sum, article) => sum + Math.max(0, (Number(article.amount) || 0) - (Number(article.paid) || 0)),
    0,
  )
  const produitAvecStatutStock: Array<EnregistrementDemo & { stockStatus: string }> = products.map((produit) => ({
    ...produit,
    stockStatus: ['Inactif', 'inactive'].includes(String(produit.status))
      ? String(produit.status)
      : obtenirStatutStock(Number(produit.stock) || 0, Number(produit.reorderLevel ?? 12)),
  }))
  const stockDetailProducts = [...produitAvecStatutStock].sort((premier, second) => {
    const priority = (produit: typeof produitAvecStatutStock[number]) => produit.stockStatus === 'Rupture' ? 0 : produit.stockStatus === 'Stock bas' ? 1 : 2
    return priority(premier) - priority(second)
  })
  const basStock = stockDetailProducts.filter((produit) => (
    produit.stockStatus === 'Stock bas' || produit.stockStatus === 'Rupture'
  ))
  const duReceivables = receivables.filter((enregistrement) => Number(enregistrement.amount) > Number(enregistrement.paid))
  const duFournisseurDebts = suppliers.filter((fournisseur) => Number(fournisseur.balance) > 0)
  const actifMagasinCompte = tableauDeBordStores.filter((magasin) => magasin.status === 'Actif').length
  const selectionneMagasinCaisseOuvrir = openCashStores.includes(tableauDeBordMagasin)
  const tableauDeBordOuvrirCaisseCompte = isOwner && tableauDeBordMagasin !== TOUS_MAGASINS
    ? Number(selectionneMagasinCaisseOuvrir)
    : openCashSessionCount
  const caisseStores = tableauDeBordStores.filter((magasin) => (
    tableauDeBordMagasin === TOUS_MAGASINS || magasin.name === tableauDeBordMagasin
  ))
  const caisseDetailStores = isOwner
    ? caisseStores
    : caisseStores.filter((magasin) => magasin.name === activeStore)
  const graphiqueDonnees = obtenirPeriodeGraphiqueDonnees(ventes, achats, period, aujourdhui)
  const graphiqueTickInterval = period === '90days' ? 13 : period === '30days' ? 4 : period === 'month' ? 2 : 0

  const inventaireByCategorie = products.reduce<Record<string, number>>((totals, produit) => {
    const categorie = String(produit.category ?? 'Sans catégorie')
    totals[categorie] = (totals[categorie] ?? 0) + (Number(produit.stock) || 0) * (Number(produit.price) || 0)
    return totals
  }, {})
  const inventaireRepartition = Object.entries(inventaireByCategorie)
    .filter(([, value]) => value > 0)
    .sort((premier, second) => second[1] - premier[1])
    .map(([name, value], indice) => ({ name, value, color: graphiqueColors[indice % graphiqueColors.length] }))
  const ventesByMagasin = tableauDeBordStores.map((magasin, indice) => ({
    name: String(magasin.name),
    value: periodeVentes
      .filter((vente) => vente.store === magasin.name)
      .reduce((sum, vente) => sum + (Number(vente.total) || 0), 0),
    color: graphiqueColors[indice % graphiqueColors.length],
  })).filter((magasin) => magasin.value > 0)
  const repartitionDonnees = distributionView === 'inventory' ? inventaireRepartition : ventesByMagasin
  const repartitionTotal = repartitionDonnees.reduce((sum, entree) => sum + entree.value, 0)
  const periodeLibelle = periodeOptions.find((option) => option.value === period)?.label ?? '7 derniers jours'
  const visibleDashboardStats = hasPermission('Statistiques des ventes') ? dashboardStats : null

  const recentActivite: RecentActivite[] = [
    ...ventes.map((vente) => ({
      id: `sale-${vente.id}`,
      kind: 'sale' as const,
      icon: ShoppingCart,
      title: String(vente.id),
      description: `Vente · ${String(vente.customer)}${isOwner && tableauDeBordMagasin === TOUS_MAGASINS ? ` · ${String(vente.store)}` : ''}`,
      date: String(vente.date ?? ''),
      timestamp: analyserEnregistrementDate(vente.date)?.getTime() ?? 0,
      amount: Number(vente.total) || 0,
    })),
    ...achats.map((achat) => ({
      id: `purchase-${achat.id}`,
      kind: 'purchase' as const,
      icon: Truck,
      title: String(achat.id),
      description: `Achat · ${String(achat.supplier)}${isOwner && tableauDeBordMagasin === TOUS_MAGASINS ? ` · ${String(achat.store)}` : ''}`,
      date: String(achat.date ?? ''),
      timestamp: analyserEnregistrementDate(achat.date)?.getTime() ?? 0,
      amount: Number(achat.amount) || 0,
    })),
    ...stockMovements.map((mouvement) => ({
      id: `stock-${mouvement.id}`,
      kind: 'stock' as const,
      icon: Boxes,
      title: String(mouvement.product),
      description: `${String(mouvement.type)} · ${Number(mouvement.quantity) > 0 ? '+' : ''}${formaterQuantite(String(mouvement.quantity))} ${isOwner && tableauDeBordMagasin === TOUS_MAGASINS ? `· ${String(mouvement.store)}` : ''}`,
      date: String(mouvement.date ?? ''),
      timestamp: analyserEnregistrementDate(mouvement.date)?.getTime() ?? 0,
    })),
    ...activiteRecords.map((enregistrement) => ({
      id: `activity-${enregistrement.id}`,
      kind: 'activity' as const,
      icon: ClipboardCheck,
      title: String(enregistrement.action),
      description: `${String(enregistrement.actor)} · ${String(enregistrement.detail)}${isOwner && tableauDeBordMagasin === TOUS_MAGASINS ? ` · ${String(enregistrement.store)}` : ''}`,
      date: String(enregistrement.date ?? ''),
      timestamp: analyserEnregistrementDate(enregistrement.date)?.getTime() ?? 0,
    })),
  ].sort((premier, second) => second.timestamp - premier.timestamp).slice(0, 5)

  const detailTitre: Record<DetailTableauDeBord, string> = {
    sales: 'Ventes de la période',
    purchases: 'Achats de la période',
    customers: 'Liste des clients',
    stock: 'État du stock',
    receivables: 'Créances à recevoir',
    cash: 'État des caisses',
  }
  const detailRoute: Record<DetailTableauDeBord, string> = {
    sales: '/sales',
    purchases: '/purchases',
    customers: '/customers',
    stock: '/stock',
    receivables: '/receivables',
    cash: '/cash',
  }

  const detailRows: Record<DetailTableauDeBord, LigneDetailTableauDeBord[]> = {
    sales: periodeVentes.map((vente) => ({
      id: vente.id,
      module: 'sales',
      record: vente,
      title: String(vente.id),
      subtitle: `${formaterDateEtHeure(String(vente.date))?.date ?? 'Date inconnue'}\n${formaterDateEtHeure(String(vente.date))?.heure ?? ''} · ${String(vente.customer)}${isOwner && tableauDeBordMagasin === TOUS_MAGASINS ? ` · ${String(vente.store)}` : ''}`,
      value: formaterArgent(Number(vente.total) || 0),
      status: String(vente.status),
    })),
    purchases: periodeAchats.map((achat) => ({
      id: achat.id,
      module: 'purchases',
      record: achat,
      title: `${String(achat.id)} · ${String(achat.supplier)}`,
      subtitle: `${String(achat.date)}${isOwner && tableauDeBordMagasin === TOUS_MAGASINS ? ` · ${String(achat.store)}` : ''}`,
      value: formaterArgent(Number(achat.amount) || 0),
      status: String(achat.status),
    })),
    customers: customers.map((client) => ({
      id: client.id,
      module: 'customers',
      record: client,
      title: String(client.name),
      subtitle: `${String(client.id)} · ${String(client.type)}${client.phone ? ` · ${String(client.phone)}` : ''}`,
      value: formaterArgent(Number(client.balance) || 0),
      status: String(client.status),
    })),
    stock: stockDetailProducts.map((produit) => ({
      id: produit.id,
      module: 'products',
      record: produit,
      title: String(produit.name),
      subtitle: `${String(produit.category)} · ${isOwner && tableauDeBordMagasin === TOUS_MAGASINS ? `${String(produit.store)} · ` : ''}${formaterQuantite(Number(produit.stock) || 0)} ${String(produit.unit)} disponible(s)`,
      status: String(produit.stockStatus),
    })),
    receivables: duReceivables.map((creance) => ({
      id: creance.id,
      module: 'receivables',
      record: creance,
      title: String(creance.customer),
      subtitle: `${String(creance.id)} · Échéance : ${String(creance.dueDate)}`,
      value: formaterArgent(Math.max(0, (Number(creance.amount) || 0) - (Number(creance.paid) || 0))),
      status: String(creance.status),
    })),
    cash: caisseDetailStores.map((magasin) => {
      const estOuvrir = isOwner ? openCashStores.includes(String(magasin.name)) : cashSessionOpen
      return {
        id: magasin.id,
        module: 'stores',
        record: magasin,
        title: String(magasin.name),
        subtitle: `${String(magasin.location ?? '')}${magasin.manager ? ` · Responsable : ${String(magasin.manager)}` : ''}`,
        status: estOuvrir ? 'Ouverte' : 'Fermée',
      }
    }),
  }

  const detailSummary: Record<DetailTableauDeBord, { label: string; value: string; empty: string }> = {
    sales: { label: `${periodeVentes.length} vente(s) · ${periodeLibelle}`, value: formaterArgent(ventesTotal), empty: 'Aucune vente enregistrée sur cette période.' },
    purchases: { label: `${periodeAchats.length} achat(s) · ${periodeLibelle}`, value: formaterArgent(achatTotal), empty: 'Aucun achat enregistré sur cette période.' },
    customers: { label: `${customers.length} client(s) enregistré(s)`, value: `${formaterArgent(clientSolde)} de solde client`, empty: 'Aucun client enregistré pour cette vue.' },
    stock: { label: `${products.length} référence(s) · ${basStock.length} alerte(s)`, value: `${new Intl.NumberFormat('fr-FR').format(inventaireTotal)} article(s)`, empty: 'Aucun produit enregistré pour cette vue.' },
    receivables: { label: `${duReceivables.length} créance(s) non réglée(s)`, value: formaterArgent(receivablesTotal), empty: 'Aucune créance à recevoir pour cette vue.' },
    cash: { label: tableauDeBordMagasin === TOUS_MAGASINS ? `${actifMagasinCompte} magasin(s) actif(s)` : tableauDeBordScope, value: tableauDeBordMagasin === TOUS_MAGASINS ? `${tableauDeBordOuvrirCaisseCompte} ouverte(s)` : selectionneMagasinCaisseOuvrir || (!isOwner && cashSessionOpen) ? 'Ouverte' : 'Fermée', empty: 'Aucun magasin disponible pour cette vue.' },
  }

  function selectionnerTableauDeBordMagasin(evenement: ChangeEvent<HTMLSelectElement>) {
    setActiveStore(evenement.target.value)
  }

  function selectionnerPeriode(evenement: ChangeEvent<HTMLSelectElement>) {
    setPeriod(evenement.target.value as PeriodeTableauDeBord)
  }

  const aujourdhuiLibelle = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(maintenant)
  const nomUtilisateur = String(currentAccount.name ?? '').trim().split(/\s+/)[0] || 'Utilisateur'
  const tendanceChiffreAffaires = calculerTendance(ventesTotal, ventesPrecedentesTotal)
  const tendanceNombreVentes = calculerTendance(periodeVentes.length, ventesPeriodePrecedente.length)

  return (
    <div className="dashboard-page">
      <TitrePage
        eyebrow={aujourdhuiLibelle.charAt(0).toLocaleUpperCase('fr') + aujourdhuiLibelle.slice(1)}
        title={`Bonjour, ${nomUtilisateur} !`}
        description={`Vue d’ensemble de votre activité pour ${tableauDeBordScope}.`}
        actions={
          <div className="dashboard-header-actions">
            <label className="dashboard-control dashboard-control--period">
              <span>Période</span>
              <select aria-label="Période du tableau de bord" value={period} onChange={selectionnerPeriode}>
                {periodeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
            {isOwner && (
              <label className="dashboard-control">
                <span>Magasin</span>
                <select aria-label="Magasin du tableau de bord" value={activeStore} onChange={selectionnerTableauDeBordMagasin}>
                  <option value={TOUS_MAGASINS}>Tous les magasins</option>
                  {tableauDeBordStores.filter((magasin) => magasin.status === 'Actif').map((magasin) => (
                    <option key={magasin.id} value={String(magasin.name)}>{String(magasin.name)}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
        }
      />

      <section className="stats-grid" aria-label="Indicateurs clés">
        <CarteStatistique label="Chiffre d’affaires" value={formaterArgent(visibleDashboardStats?.revenue ?? ventesTotal)} trend={tendanceChiffreAffaires} detail={tendanceChiffreAffaires ? 'vs période précédente' : `${visibleDashboardStats?.count ?? periodeVentes.length} vente(s) · ${periodeLibelle.toLocaleLowerCase('fr')}`} icon={CircleDollarSign} tone="blue" onClick={() => setDetail('sales')} />
        <CarteStatistique label="Nombre de ventes" value={new Intl.NumberFormat('fr-FR').format(visibleDashboardStats?.count ?? periodeVentes.length)} trend={tendanceNombreVentes} detail={tendanceNombreVentes ? 'vs période précédente' : `Sur ${periodeLibelle.toLocaleLowerCase('fr')}`} icon={ShoppingCart} tone="sky" onClick={() => setDetail('sales')} />
        <CarteStatistique label="Bénéfice brut" value={visibleDashboardStats && hasPermission('Voir prix d’achat et marges') ? formaterArgent(visibleDashboardStats.profit) : '—'} detail={visibleDashboardStats && hasPermission('Voir prix d’achat et marges') ? 'Ventes moins coût des articles' : 'Permission de consultation du coût requise'} icon={TrendingUp} tone="green" />
        <CarteStatistique label="Valeur du stock" value={formaterArgent(inventaireValeur)} detail="Valorisation au prix de vente" icon={Boxes} tone="blue" onClick={() => setDetail('stock')} />
        <CarteStatistique label="Stock à surveiller" value={String(basStock.length)} detail={`${basStock.filter((produit) => produit.stockStatus === 'Rupture').length} rupture(s) · ${basStock.filter((produit) => produit.stockStatus === 'Stock bas').length} stock(s) bas`} icon={Package} tone="amber" onClick={() => setDetail('stock')} />
        {centralWarehouseStats && <CarteStatistique label="Stock du dépôt central" value={centralWarehouseStats.stock_value === undefined ? `${new Intl.NumberFormat('fr-FR').format(centralWarehouseStats.quantity)} article(s)` : formaterArgent(centralWarehouseStats.stock_value)} detail={`${centralWarehouseStats.product_count} référence(s) · ${new Intl.NumberFormat('fr-FR').format(centralWarehouseStats.in_transit_quantity)} en transit`} icon={Warehouse} tone="sky" onClick={() => navigate('/central-warehouse')} />}
      </section>

      <section className="dashboard-glance" aria-label="Autres indicateurs">
        <button type="button" className="glance-item" onClick={() => setDetail('purchases')}>
          <span className="glance-icon"><Truck aria-hidden="true" /></span>
          <span className="glance-copy"><small>Achats sur la période</small><strong>{formaterArgent(achatTotal)}</strong></span>
          <ArrowUpRight aria-hidden="true" />
        </button>
        <button type="button" className="glance-item" onClick={() => setDetail('customers')}>
          <span className="glance-icon"><Users aria-hidden="true" /></span>
          <span className="glance-copy"><small>Clients enregistrés</small><strong>{new Intl.NumberFormat('fr-FR').format(customers.length)}</strong></span>
          <ArrowUpRight aria-hidden="true" />
        </button>
        <button type="button" className="glance-item" onClick={() => setDetail('cash')}>
          <span className="glance-icon"><Wallet aria-hidden="true" /></span>
          <span className="glance-copy">
            <small>{isOwner && tableauDeBordMagasin === TOUS_MAGASINS ? 'Caisses ouvertes' : 'État de la caisse'}</small>
            <strong>{isOwner && tableauDeBordMagasin === TOUS_MAGASINS ? `${tableauDeBordOuvrirCaisseCompte} / ${actifMagasinCompte}` : (isOwner ? selectionneMagasinCaisseOuvrir : cashSessionOpen) ? 'Ouverte' : 'Fermée'}</strong>
          </span>
          <ArrowUpRight aria-hidden="true" />
        </button>
      </section>

      <section className="dashboard-grid" aria-label="Analyses et activité">
        <article className="panel sales-chart-panel">
          <div className="panel-heading">
            <div>
              <span className="panel-kicker">TENDANCE</span>
              <h2>Ventes et achats</h2>
              <p>Montants enregistrés · {periodeLibelle.toLocaleLowerCase('fr')}</p>
            </div>
            <span className="panel-period">{periodeLibelle}</span>
          </div>
          {periodeVentes.length === 0 && periodeAchats.length === 0 ? (
            <div className="chart-empty-state">Aucune vente ou aucun achat enregistré sur cette période.</div>
          ) : (
            <>
              <div className="chart-legend">
                <span><i className="legend-dot legend-dot--sales" />Ventes</span>
                <span><i className="legend-dot legend-dot--purchases" />Achats</span>
              </div>
              <div className="sales-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={graphiqueDonnees} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--couleur-graphique-1)" stopOpacity={0.38} />
                        <stop offset="95%" stopColor="var(--couleur-graphique-1)" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="purchasesFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--couleur-graphique-4)" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="var(--couleur-graphique-4)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="var(--couleur-bordure)" strokeDasharray="3 5" />
                    <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: 'var(--couleur-estompee)', fontSize: 11 }} interval={graphiqueTickInterval} dy={9} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--couleur-estompee)', fontSize: 10 }} tickFormatter={(valeur: number) => valeur >= 1_000_000 ? `${(valeur / 1_000_000).toLocaleString('fr-FR')} M` : new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(valeur)} width={44} />
                    <Tooltip
                      labelFormatter={(libelle) => String(libelle)}
                      formatter={(valeur, nom) => [formaterArgent(Number(valeur)), String(nom)]}
                      contentStyle={{ border: '1px solid var(--couleur-bordure)', borderRadius: 12, boxShadow: '0 8px 24px rgba(2, 16, 36, 0.1)', fontSize: 12 }}
                    />
                    <Area type="monotone" dataKey="sales" name="Ventes" stroke="var(--couleur-graphique-1)" strokeWidth={3} fill="url(#salesFill)" activeDot={{ r: 5, strokeWidth: 0 }} />
                    <Area type="monotone" dataKey="purchases" name="Achats" stroke="var(--couleur-graphique-4)" strokeWidth={2.5} fill="url(#purchasesFill)" activeDot={{ r: 5, strokeWidth: 0 }} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </>
          )}
        </article>

        {visibleDashboardStats && <article className="panel top-products-panel">
          <div className="panel-heading">
            <div><span className="panel-kicker">VENTES</span><h2>Produits les plus vendus</h2><p>Quantités vendues · {periodeLibelle.toLocaleLowerCase('fr')}</p></div>
          </div>
          {visibleDashboardStats.topProducts.length === 0
            ? <div className="chart-empty-state">Aucun produit vendu sur cette période.</div>
            : <ol className="top-products-list">{visibleDashboardStats.topProducts.map((product, index) => <li key={product.product_name_snapshot}><span>{index + 1}</span><strong>{product.product_name_snapshot}</strong><b>{formaterQuantite(product.quantity)}</b></li>)}</ol>}
        </article>}

        <article className="panel distribution-panel">
          <div className="panel-heading">
            <div>
              <span className="panel-kicker">RÉPARTITION</span>
              <h2>{distributionView === 'inventory' ? 'Stock par catégorie' : 'Ventes par magasin'}</h2>
              <p>{distributionView === 'inventory' ? 'Valeur estimée au prix de vente' : `Chiffre d’affaires · ${periodeLibelle.toLocaleLowerCase('fr')}`}</p>
            </div>
            <label className="distribution-select">
              <span className="sr-only">Choisir la répartition à afficher</span>
              <select value={distributionView} onChange={(evenement) => setDistributionView(evenement.target.value as VueRepartition)}>
                <option value="inventory">Par catégorie</option>
                <option value="stores">Par magasin</option>
              </select>
            </label>
          </div>
          {repartitionTotal === 0 ? (
            <div className="chart-empty-state">Aucune donnée disponible pour cette répartition.</div>
          ) : (
            <>
              <div className="distribution-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={repartitionDonnees} dataKey="value" nameKey="name" innerRadius={65} outerRadius={91} paddingAngle={3} stroke="none">
                      {repartitionDonnees.map((entree) => <Cell key={entree.name} fill={entree.color} />)}
                    </Pie>
                    <Tooltip formatter={(valeur) => [formaterArgent(Number(valeur)), 'Montant']} contentStyle={{ border: '1px solid var(--couleur-bordure)', borderRadius: 12, fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="distribution-total">
                  <strong>{formaterArgent(repartitionTotal)}</strong>
                  <span>{distributionView === 'inventory' ? 'Valeur du stock' : 'Total des ventes'}</span>
                </div>
              </div>
              <div className="distribution-legend">
                {repartitionDonnees.slice(0, 5).map((entree) => (
                  <div className="distribution-legend-item" key={entree.name}>
                    <i style={{ backgroundColor: entree.color }} />
                    <span>{entree.name}</span>
                    <strong>{repartitionTotal > 0 ? `${Math.round((entree.value / repartitionTotal) * 100)} %` : '0 %'}</strong>
                  </div>
                ))}
              </div>
            </>
          )}
        </article>

        <article className="panel activity-panel">
          <div className="panel-heading">
            <div>
              <span className="panel-kicker">JOURNAL</span>
              <h2>Activité récente</h2>
              <p>Dernières ventes, réceptions et opérations</p>
            </div>
            <Link className="panel-link" to="/activity">Tout voir <ArrowRight aria-hidden="true" /></Link>
          </div>
          {recentActivite.length === 0 ? (
            <div className="dashboard-empty-state"><ClipboardCheck aria-hidden="true" /><strong>Aucune activité récente</strong><span>Les nouvelles opérations apparaîtront ici.</span></div>
          ) : (
            <div className="recent-activity-list">
              {recentActivite.map((article) => {
                const Icone = article.icon
                const dateAffichee = formaterDateEtHeure(article.date)
                return (
                  <div className="recent-activity-item" key={article.id}>
                    <span className={`activity-icon activity-icon--${article.kind}`}><Icone aria-hidden="true" /></span>
                    <span className="activity-copy">
                      <strong>{article.title}</strong>
                      <small>{article.description}</small>
                    </span>
                    <span className="activity-meta">
                      {article.amount !== undefined && <strong>{formaterArgent(article.amount)}</strong>}
                      <small className="activity-date">{dateAffichee ? <><span>{dateAffichee.date}</span><span>{dateAffichee.heure}</span></> : 'Date non renseignée'}</small>
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </article>

        <article className="panel alerts-panel">
          <div className="panel-heading">
            <div>
              <span className="panel-kicker">À SUIVRE</span>
              <h2>Points d’attention</h2>
              <p>Éléments nécessitant une vérification</p>
            </div>
            <span className="alert-count">{basStock.length + duReceivables.length + duFournisseurDebts.length + payments.filter((paiement) => paiement.status === 'À vérifier').length}</span>
          </div>
          <div className="dashboard-alert-list">
            {basStock.slice(0, 3).map((produit) => (
              <Link className="dashboard-alert-item" to="/stock" key={`product-${produit.id}`}>
                <span className={`alert-icon ${produit.stockStatus === 'Rupture' ? 'alert-icon--danger' : 'alert-icon--warning'}`}><Package aria-hidden="true" /></span>
                <span className="alert-copy"><strong>{String(produit.name)}</strong><small>{isOwner && tableauDeBordMagasin === TOUS_MAGASINS ? `${String(produit.store)} · ` : ''}{Number(produit.stock) || 0} {String(produit.unit)} restant(s)</small></span>
                <BadgeStatut status={String(produit.stockStatus)} />
              </Link>
            ))}
            {duReceivables.slice(0, 2).map((creance) => (
              <Link className="dashboard-alert-item" to="/receivables" key={`receivable-${creance.id}`}>
                <span className="alert-icon alert-icon--info"><CreditCard aria-hidden="true" /></span>
                <span className="alert-copy"><strong>{String(creance.customer)}</strong><small>Créance · {String(creance.dueDate)}</small></span>
                <strong className="alert-amount">{formaterArgent(Math.max(0, (Number(creance.amount) || 0) - (Number(creance.paid) || 0)))}</strong>
              </Link>
            ))}
            {duFournisseurDebts.slice(0, 2).map((fournisseur) => (
              <Link className="dashboard-alert-item" to="/suppliers" key={`supplier-${fournisseur.id}`}>
                <span className="alert-icon alert-icon--info"><Truck aria-hidden="true" /></span>
                <span className="alert-copy"><strong>{String(fournisseur.name)}</strong><small>Dette fournisseur · {String(fournisseur.status)}</small></span>
                <strong className="alert-amount">{formaterArgent(Number(fournisseur.balance) || 0)}</strong>
              </Link>
            ))}
            {payments.filter((paiement) => paiement.status === 'À vérifier').slice(0, 2).map((paiement) => (
              <Link className="dashboard-alert-item" to="/payments" key={`payment-${paiement.id}`}>
                <span className="alert-icon alert-icon--info"><CreditCard aria-hidden="true" /></span>
                <span className="alert-copy"><strong>Paiement à vérifier</strong><small>{String(paiement.party)} · {String(paiement.method)}</small></span>
                <strong className="alert-amount">{formaterArgent(Number(paiement.amount) || 0)}</strong>
              </Link>
            ))}
            {basStock.length + duReceivables.length + duFournisseurDebts.length + payments.filter((paiement) => paiement.status === 'À vérifier').length === 0 && (
              <div className="dashboard-clear-state"><span>✓</span><strong>Tout est en ordre</strong><small>Aucune alerte à traiter pour cette vue.</small></div>
            )}
          </div>
          {duReceivables.length > 0 && (
            <Link className="alert-footer-link" to="/receivables">
              Voir les {duReceivables.length} créance(s) à recevoir
              <span>{formaterArgent(receivablesTotal)} <ArrowRight aria-hidden="true" /></span>
            </Link>
          )}
        </article>
      </section>

      {detail && (
        <FenetreModale
          title={detailTitre[detail]}
          description={`Informations pour ${tableauDeBordScope}.`}
          onClose={() => setDetail(null)}
          wide
          className="modal--dashboard"
        >
          <div className="dashboard-detail">
            <div className="dashboard-detail-summary">
              <span>{detailSummary[detail].label}</span>
              <strong>{detailSummary[detail].value}</strong>
            </div>
            <ListeDetailTableauDeBord
              rows={detailRows[detail]}
              emptyMessage={detailSummary[detail].empty}
              onSelect={(row) => navigate(`/details/${row.module}/${row.id}`, {
                state: {
                  record: row.record,
                  title: row.title,
                  description: row.subtitle,
                  fields: Object.keys(row.record).filter((key) => key !== 'id').map((key) => ({ key, label: key.replace(/_/g, ' ') })),
                  backTo: '/',
                },
              })}
            />
            <div className="dashboard-detail-actions">
              <Bouton variant="secondary" type="button" onClick={() => setDetail(null)}>Fermer</Bouton>
              <Link className="button button--primary button--medium" to={detailRoute[detail]} onClick={() => setDetail(null)}>Ouvrir le module</Link>
            </div>
          </div>
        </FenetreModale>
      )}
    </div>
  )
}
