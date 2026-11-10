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
import Bouton from '../../composants/commun/Bouton'
import TitrePage from '../../composants/commun/TitrePage'
import { TOUS_MAGASINS, tableauDeBordVentes, initialResources } from '../../donnees/donneesDemo'
import { useApp } from '../../contextes/utiliserApplication'
import { formaterArgent } from '../../utilitaires/formatage'
import { telechargerCsv, telechargerXlsx } from '../../utilitaires/tableur'
import './Rapports.css'

const colors = ['#1B2A49', '#FCA311', '#6B7280', '#E5E5E5']

export default function Rapports() {
  const { resources, activeStore, setActiveStore, currentAccount, isOwner, notify } = useApp()
  const [period, setPeriod] = useState('Cette semaine')
  const attribueMagasinIds = String(currentAccount.storeIds ?? '').split(',').filter(Boolean)
  const autoriseStores = resources.stores.filter((magasin) => (
    magasin.status === 'Actif' && (isOwner || attribueMagasinIds.includes(magasin.id))
  ))
  const brutDonnees = period === 'Cette semaine'
    ? tableauDeBordVentes
    : tableauDeBordVentes.map((point, indice) => ({ ...point, sales: Math.round(point.sales * (0.7 + indice * 0.055)) }))
  const totalVentes = useMemo(() => resources.sales.reduce((sum, article) => sum + Number(article.total), 0), [resources.sales])
  const totalAchats = resources.purchases.reduce((sum, article) => sum + Number(article.amount), 0)
  const ventesScale = totalVentes / initialResources.sales.reduce((sum, article) => sum + Number(article.total), 0)
  const achatScale = totalAchats / initialResources.purchases.reduce((sum, article) => sum + Number(article.amount), 0)
  const donnees = brutDonnees.map((article) => ({
    ...article,
    sales: Math.round(article.sales * ventesScale),
    purchases: Math.round(article.purchases * achatScale),
  }))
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
      <TitrePage eyebrow="Analyse d’activité" title="Rapports & statistiques" description="Suivez les ventes, les stocks et les crédits de vos magasins." actions={<><Bouton variant="secondary" icon={<Printer />} onClick={() => window.print()}>Imprimer / PDF</Bouton><Bouton variant="secondary" icon={<Download />} onClick={exporterRapport}>Exporter CSV</Bouton><Bouton icon={<Download />} onClick={exporterExcel}>Exporter Excel</Bouton></>} />
      <div className="report-filters">
        <label><span>Période</span><select value={period} onChange={(evenement) => setPeriod(evenement.target.value)}><option>Cette semaine</option><option>30 derniers jours</option></select></label>
        <label><span>Magasin</span><select value={activeStore} onChange={(evenement) => setActiveStore(evenement.target.value)}>{!activeStore && <option value="" disabled>Choisir un magasin</option>}{autoriseStores.map((magasin) => <option key={magasin.id}>{String(magasin.name)}</option>)}{isOwner && <option>{TOUS_MAGASINS}</option>}</select></label>
      </div>
      <section className="report-summary">
        <article><span>Ventes</span><strong>{formaterArgent(totalVentes)}</strong><small>Factures enregistrées</small></article>
        <article><span>Articles suivis</span><strong>{resources.products.length}</strong><small>Références suivies</small></article>
        <article><span>Stock sous le seuil</span><strong>{resources.products.filter((article) => article.status !== 'Actif').length}</strong><small>À réapprovisionner ou vérifier</small></article>
        <article><span>Créances restantes</span><strong>{formaterArgent(resources.receivables.reduce((sum, article) => sum + Number(article.amount) - Number(article.paid), 0))}</strong><small>Soldes enregistrés</small></article>
      </section>
      <section className="reports-charts">
        <article className="report-panel">
          <div className="report-panel-heading"><div><h2>Ventes et achats</h2><p>Montants en Ariary · {period.toLowerCase()}</p></div></div>
          <div className="report-chart report-chart--wide">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={donnees} margin={{ left: -14, right: 8, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#edf1f5" strokeDasharray="3 3" />
                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#8390a0', fontSize: 10 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#9aa5b2', fontSize: 9 }} tickFormatter={(valeur: number) => `${valeur / 1000000}M`} />
                <Tooltip formatter={(valeur) => [formaterArgent(Number(valeur)), '']} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 10 }} />
                <Bar dataKey="sales" name="Ventes" fill="#1B2A49" radius={[4, 4, 0, 0]} />
                <Bar dataKey="purchases" name="Achats" fill="#FCA311" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>
        <article className="report-panel">
          <div className="report-panel-heading"><div><h2>Répartition du stock</h2><p>Par catégorie · quantités indicatives</p></div></div>
          <div className="report-chart report-chart--pie">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={stockRepartition} dataKey="value" nameKey="name" innerRadius={48} outerRadius={72} paddingAngle={3}>
                  {stockRepartition.map((article, indice) => <Cell key={article.name} fill={colors[indice % colors.length]} />)}
                </Pie>
                <Tooltip formatter={(valeur) => [`${valeur}%`, 'Part']} />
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
