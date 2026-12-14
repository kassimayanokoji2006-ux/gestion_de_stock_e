import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowDownLeft, ArrowLeftRight, Boxes, CircleAlert, ClipboardCheck, History, Package, Plus, RefreshCw, Search } from 'lucide-react'
import Bouton from '../../composants/commun/Bouton'
import TableauDonnees from '../../composants/commun/TableauDonnees'
import FenetreModale from '../../composants/commun/FenetreModale'
import TitrePage from '../../composants/commun/TitrePage'
import CarteStatistique from '../../composants/commun/CarteStatistique'
import { useApp } from '../../contextes/utiliserApplication'
import { DEPOT_CENTRAL, TOUS_MAGASINS } from '../../donnees/donneesDemo'
import { apiClient } from '../../services/api'
import type { EnregistrementDemo } from '../../types'
import { formaterQuantite } from '../../utilitaires/formatage'
import { obtenirStatutStock } from '../../utilitaires/statutStock'
import AffectationsProduits from '../AffectationsProduits/AffectationsProduits'
import TransfertsStock from '../TransfertsStock/TransfertsStock'
import EntreesSorties from '../EntreesSorties/EntreesSorties'
import ReceptionsTransfertsDepot from './ReceptionsTransfertsDepot'
import './Stock.css'

type ModeDialogue = 'movement' | 'inventory' | 'transfer'

const columns = [
  { key: 'product', label: 'Produit' },
  { key: 'id', label: 'Référence' },
  { key: 'type', label: 'Mouvement' },
  { key: 'quantity', label: 'Quantité' },
  { key: 'store', label: 'Magasin' },
  { key: 'date', label: 'Date' },
  { key: 'status', label: 'Statut' },
]

const inventoryColumns = [
  { key: 'name', label: 'Produit' },
  { key: 'code', label: 'Référence' },
  { key: 'category', label: 'Catégorie' },
  { key: 'store', label: 'Magasin' },
  { key: 'stock', label: 'Quantité' },
  { key: 'purchaseCost', label: "Prix d'achat" },
  { key: 'stockValue', label: 'Valeur' },
  { key: 'status', label: 'Statut' },
]

type VueStock = 'all' | 'low' | 'out' | 'history' | 'inventories'

type InventaireApi = {
  id: number
  count_number: string
  store_name: string
  status: string
  started_at: string
  completed_at: string | null
  validated_at: string | null
  created_by_name: string
  validated_by_name: string | null
  notes: string | null
  lines: Array<{
    id: number
    product_code: string
    product_name: string
    expected_quantity: number | string
    counted_quantity: number | string
    difference_quantity: number | string
    reason: string | null
  }>
}

export default function Stock() {
  const { resources, activeStore, currentAccount, isOwner, hasPermission, notify, refreshData } = useApp()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [dialog, setDialog] = useState<ModeDialogue | null>(null)
  const [productId, setProductId] = useState(() => String(resources.products[0]?.id ?? ''))
  const [movementType, setMovementType] = useState('Entrée')
  const [quantity, setQuantity] = useState('')
  const [reason, setReason] = useState('')
  const [destination, setDestination] = useState('')
  const [countedQuantity, setCountedQuantity] = useState('')
  const [search, setSearch] = useState(() => searchParams.get('q') ?? '')
  const [inventoryFilter, setInventoryFilter] = useState<VueStock>(() => {
    const filter = searchParams.get('filter')
    return ['all', 'low', 'out', 'history', 'inventories'].includes(filter ?? '') ? filter as VueStock : 'all'
  })
  const [inventories, setInventories] = useState<InventaireApi[]>([])
  const [inventoriesLoading, setInventoriesLoading] = useState(false)
  const [inventoriesError, setInventoriesError] = useState(false)
  const [categoryFilter, setCategoryFilter] = useState('Toutes les catégories')
  const [stockSection, setStockSection] = useState<'inventaire' | 'affectations' | 'transferts' | 'mouvements'>(
    () => ['inventaire', 'affectations', 'transferts', 'mouvements'].includes(searchParams.get('section') ?? '')
      ? searchParams.get('section') as 'inventaire' | 'affectations' | 'transferts' | 'mouvements'
      : 'inventaire',
  )
  const [actualisationEnCours, setActualisationEnCours] = useState(false)
  const produit = resources.products.find((article) => article.id === productId)
  const compteDifference = Number(countedQuantity) - Number(produit?.stock ?? 0)
  const peutRecevoir = isOwner || hasPermission('Réceptions et mouvements de stock')
  const peutAjuster = isOwner || hasPermission('Ajuster le stock et valider les inventaires')
  const attribueMagasinIds = String(currentAccount.storeIds ?? '').split(',').filter(Boolean)
  const transfertDestinations = resources.stores.filter((magasin) => (
    magasin.status === 'Actif' &&
    magasin.name !== activeStore &&
    (isOwner || activeStore === DEPOT_CENTRAL || attribueMagasinIds.includes(magasin.id))
  ))
  const selectionneDestination = transfertDestinations.some((magasin) => magasin.name === destination)
    ? destination
    : String(transfertDestinations[0]?.name ?? '')
  const magasinActif = resources.stores.find((magasin) => magasin.name === activeStore)
  const peutRecevoirTransfertDepot = isOwner || hasPermission('Réceptionner un transfert du dépôt')
  const peutVoirInventaires = isOwner || hasPermission('Consulter les stocks') || hasPermission('Effectuer un inventaire') || hasPermission('Valider un inventaire')

  useEffect(() => {
    if (!peutVoirInventaires) return
    let active = true
    void Promise.resolve().then(() => {
      if (!active) return null
      setInventoriesLoading(true)
      setInventoriesError(false)
      return apiClient.get<InventaireApi[]>('/inventory-counts/', {
        params: activeStore === TOUS_MAGASINS ? undefined : { store: String(resources.stores.find((store) => store.name === activeStore)?.id ?? '') },
      })
    }).then((response) => {
      if (active && response) setInventories(response.data)
    }).catch(() => {
      if (active) {
        setInventories([])
        setInventoriesError(true)
        notify('Inventaires indisponibles', 'Impossible de charger la liste des inventaires depuis le serveur.', 'error')
      }
    }).finally(() => {
      if (active) setInventoriesLoading(false)
    })
    return () => { active = false }
  }, [activeStore, notify, peutVoirInventaires, resources.stores])

  const visibleMovements = useMemo(() => resources.stock.filter((article) => {
    const matchesMagasin = activeStore === TOUS_MAGASINS || article.store === activeStore || article.source === activeStore || article.destination === activeStore
    const matchesRechercher = Object.values(article).some((valeur) => String(valeur).toLocaleLowerCase('fr').includes(search.toLocaleLowerCase('fr')))
    return matchesMagasin && matchesRechercher
  }), [resources.stock, activeStore, search])

  const enAttenteTransfers = resources.stock.filter((article) => (
    article.type === 'Transfert' &&
    article.status === 'En transit' &&
    article.destination === activeStore &&
    article.store === activeStore
  ))
  const basStock = resources.products.filter((article) => (
    obtenirStatutStock(Number(article.stock) || 0, Number(article.reorderLevel ?? 12)) !== 'Disponible'
  )).length
  const inventoryRows = useMemo(() => resources.products
    .map((article) => {
      const stock = Number(article.stock) || 0
      const purchaseCost = Number(article.purchaseCost)
      return {
        ...article,
        name: String(article.name ?? 'Produit sans nom'),
        code: String(article.code ?? article.id),
        category: String(article.category ?? 'Non classé'),
        store: String(article.store ?? activeStore),
        stock,
        ...(Number.isFinite(purchaseCost) ? { purchaseCost, stockValue: stock * purchaseCost } : {}),
        status: obtenirStatutStock(stock, Number(article.reorderLevel ?? 12)),
      }
    })
    .filter((article) => {
      const query = search.toLocaleLowerCase('fr')
      const matchesSearch = !query || [article.name, article.code, article.category, article.store]
        .some((value) => value.toLocaleLowerCase('fr').includes(query))
      const matchesCategory = categoryFilter === 'Toutes les catégories' || article.category === categoryFilter
      const matchesStock = inventoryFilter === 'all'
        || (inventoryFilter === 'low' && article.status === 'Stock bas')
        || (inventoryFilter === 'out' && article.status === 'Rupture')
      return matchesSearch && matchesCategory && matchesStock
    }), [resources.products, search, activeStore, inventoryFilter, categoryFilter])
  const inventoryCategories = useMemo(() => [
    'Toutes les catégories',
    ...new Set(resources.products.map((article) => String(article.category ?? 'Non classé'))),
  ], [resources.products])
  const inventoryHistoryRows = useMemo(() => (peutVoirInventaires ? inventories : [])
    .map((inventory) => ({
      id: String(inventory.id),
      reference: inventory.count_number,
      date: inventory.completed_at ?? inventory.started_at,
      store: inventory.store_name,
      responsible: inventory.created_by_name,
      validatedBy: inventory.validated_by_name ?? '—',
      productCount: inventory.lines.length,
      reason: inventory.notes ?? '—',
      status: inventory.status === 'completed' ? 'Terminé' : inventory.status === 'cancelled' ? 'Annulé' : 'Brouillon',
    }))
    .filter((row) => {
      const query = search.toLocaleLowerCase('fr')
      return !query || Object.values(row).some((value) => String(value).toLocaleLowerCase('fr').includes(query))
    }), [inventories, peutVoirInventaires, search])
  const categorieStockBas = resources.products.filter((article) => Number(article.stock) > 0 && Number(article.stock) <= 12).length
  const ruptureStock = resources.products.filter((article) => Number(article.stock) <= 0).length

  async function enregistrementMouvement(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault()
    const estAdjustment = movementType !== 'Entrée'
    if ((estAdjustment && !peutAjuster) || (!estAdjustment && !peutRecevoir)) {
      notify('Permission insuffisante', 'Votre compte ne peut pas enregistrer ce type de mouvement.', 'error')
      return
    }
    if (!activeStore || activeStore === TOUS_MAGASINS) {
      notify('Magasin requis', 'Sélectionnez un magasin précis avant de modifier son stock.', 'error')
      return
    }
    if (!produit || !reason.trim() || !Number.isInteger(Number(quantity)) || Number(quantity) <= 0) {
      notify('Données de mouvement invalides', 'Choisissez un produit, une quantité entière positive et indiquez un motif.', 'error')
      return
    }
    const estSortie = ['Sortie', 'Casse', 'Péremption'].includes(movementType)
    const delta = estSortie ? -Number(quantity) : Number(quantity)
    const suivantStock = Number(produit.stock) + delta
    if (suivantStock < 0) {
      notify('Stock insuffisant', `Le mouvement ferait passer le stock sous zéro (${produit.stock} disponible(s)).`, 'error')
      return
    }
    if (movementType === 'Ajustement' && !window.confirm(`Confirmer l’ajustement de ${produit.name} ? Écart : ${delta > 0 ? '+' : ''}${delta}.`)) return

    const magasin = resources.stores.find((item) => item.name === activeStore)
    if (!magasin) {
      notify('Magasin introuvable', 'Rechargez les données avant de modifier le stock.', 'error')
      return
    }
    const typeMap: Record<string, string> = {
      Entrée: 'receipt',
      Sortie: 'adjustment',
      Casse: 'damage',
      Péremption: 'expiry',
      Ajustement: 'adjustment',
    }
    try {
      await apiClient.post('/stock-movements/record/', {
        store: Number(magasin.id),
        product: Number(produit.id),
        movement_type: typeMap[movementType],
        quantity_delta: delta,
        unit_cost: Number(produit.purchaseCost ?? 0),
        reason: reason.trim(),
      })
      await refreshData()
    } catch {
      notify('Mouvement impossible', 'Le serveur a refusé la modification. Vérifiez le stock et vos autorisations.', 'error')
      return
    }
    setDialog(null)
    setQuantity('')
    setReason('')
    notify('Mouvement enregistré', 'Le stock et son historique ont été mis à jour.', 'success')
  }

  async function enregistrementInventaire(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault()
    if (!peutAjuster) {
      notify('Permission insuffisante', 'La validation des inventaires est réservée aux comptes autorisés.', 'error')
      return
    }
    if (!activeStore || activeStore === TOUS_MAGASINS) {
      notify('Magasin requis', 'Sélectionnez un magasin précis avant de compter son stock.', 'error')
      return
    }
    if (!produit || !reason.trim() || !Number.isInteger(Number(countedQuantity)) || Number(countedQuantity) < 0) {
      notify('Comptage invalide', 'Saisissez un comptage entier positif ou nul et un motif.', 'error')
      return
    }
    if (compteDifference !== 0 && !window.confirm(`Valider l’écart d’inventaire de ${compteDifference > 0 ? '+' : ''}${compteDifference} ${String(produit.unit)} ?`)) return
    const magasin = resources.stores.find((item) => item.name === activeStore)
    if (!magasin) {
      notify('Magasin introuvable', 'Rechargez les données avant de valider le comptage.', 'error')
      return
    }
    try {
      await apiClient.post('/inventory-counts/record/', {
        store: Number(magasin.id),
        product: Number(produit.id),
        counted_quantity: Number(countedQuantity),
        reason: reason.trim(),
      })
      await refreshData()
    } catch {
      notify('Inventaire impossible', 'Le serveur a refusé le comptage. Vérifiez le stock et vos autorisations.', 'error')
      return
    }
    setDialog(null)
    setReason('')
    setCountedQuantity('')
    notify('Comptage terminé', compteDifference === 0 ? 'Aucun écart constaté. Le comptage a été enregistré.' : `Écart de ${compteDifference > 0 ? '+' : ''}${compteDifference} enregistré en base.`, 'success')
  }

  async function expedierTransfert(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault()
    if (!peutRecevoir) {
      notify('Permission insuffisante', 'Votre compte ne peut pas créer de transfert de stock.', 'error')
      return
    }
    if (!activeStore || activeStore === TOUS_MAGASINS) {
      notify('Magasin requis', 'Sélectionnez le magasin de départ avant de créer un transfert.', 'error')
      return
    }
    if (!produit || !Number.isInteger(Number(quantity)) || Number(quantity) <= 0 || !reason.trim()) {
      notify('Transfert invalide', 'Choisissez un produit, une quantité entière et un motif.', 'error')
      return
    }
    if (Number(quantity) > Number(produit.stock)) {
      notify('Stock insuffisant', `Quantité disponible dans ${activeStore} : ${produit.stock}.`, 'error')
      return
    }
    if (selectionneDestination === activeStore) {
      notify('Magasin destinataire invalide', 'Choisissez une destination différente du magasin de départ.', 'error')
      return
    }
    if (!transfertDestinations.some((magasin) => magasin.name === selectionneDestination)) {
      notify('Magasin destinataire non attribué', 'Le compte doit être affecté au magasin de destination pour y transférer du stock.', 'error')
      return
    }
    const sourceStore = resources.stores.find((store) => store.name === activeStore)
    const destinationStore = resources.stores.find((store) => store.name === selectionneDestination)
    if (!sourceStore || !destinationStore) {
      notify('Magasins introuvables', 'Rechargez les données avant de créer le transfert.', 'error')
      return
    }
    try {
      await apiClient.post('/stock-transfers/dispatch/', {
        source_store: Number(sourceStore.id),
        destination_store: Number(destinationStore.id),
        product: Number(produit.id),
        quantity: Number(quantity),
        reason: reason.trim(),
      })
      await refreshData()
    } catch {
      notify('Transfert impossible', 'Le serveur a refusé l’expédition. Vérifiez le stock et les magasins.', 'error')
      return
    }
    setDialog(null)
    setQuantity('')
    setReason('')
    notify('Transfert expédié', 'Le stock source a été débité. La réception est à confirmer au magasin destinataire.', 'success')
  }

  async function confirmerTransfert(transfert: EnregistrementDemo) {
    if (!peutRecevoir || String(transfert.destination) !== activeStore) {
      notify('Réception non autorisée', 'Seul un utilisateur autorisé et affecté au magasin de destination peut confirmer ce transfert.', 'error')
      return
    }
    const transferId = Number(transfert.databaseTransferId)
    if (!transferId) {
      notify('Transfert introuvable', 'Rechargez la liste avant de confirmer la réception.', 'error')
      return
    }
    try {
      await apiClient.post(`/stock-transfers/${transferId}/receive/`)
      await refreshData()
    } catch {
      notify('Réception impossible', 'Le serveur a refusé la réception. Le transfert a peut-être déjà été reçu.', 'error')
      return
    }
    notify('Réception confirmée', `Le stock de ${String(transfert.destination)} a été actualisé en base.`, 'success')
  }

  function afficherDialog(mode: ModeDialogue) {
    setDialog(mode)
    setProductId(String(resources.products[0]?.id ?? ''))
    setQuantity('')
    setReason('')
  }

  async function actualiserDonnees() {
    if (actualisationEnCours) return
    setActualisationEnCours(true)
    try {
      const actualisationReussie = await refreshData()
      if (actualisationReussie) {
        notify('Données actualisées', 'Les stocks, mouvements et transferts ont été rechargés depuis le serveur.', 'success')
      }
    } finally {
      setActualisationEnCours(false)
    }
  }

  const ongletsStock = (
    <div className="stock-view-tabs stock-section-tabs" role="tablist" aria-label="Sections de gestion des stocks">
      <button type="button" className={stockSection === 'inventaire' ? 'stock-view-tab stock-view-tab--active' : 'stock-view-tab'} onClick={() => setStockSection('inventaire')}>Inventaire</button>
      <button type="button" className={stockSection === 'affectations' ? 'stock-view-tab stock-view-tab--active' : 'stock-view-tab'} onClick={() => setStockSection('affectations')}>Affectations produits</button>
      <button type="button" className={stockSection === 'transferts' ? 'stock-view-tab stock-view-tab--active' : 'stock-view-tab'} onClick={() => setStockSection('transferts')}>Transferts entre magasins</button>
      <button type="button" className={stockSection === 'mouvements' ? 'stock-view-tab stock-view-tab--active' : 'stock-view-tab'} onClick={() => setStockSection('mouvements')}>Entrées / Sorties</button>
    </div>
  )

  if (stockSection !== 'inventaire') {
    return (
      <div className="stock-page">
        {ongletsStock}
        {stockSection === 'affectations' && <AffectationsProduits />}
        {stockSection === 'transferts' && <TransfertsStock />}
        {stockSection === 'mouvements' && <EntreesSorties />}
      </div>
    )
  }

  return (
    <div className="stock-page">
      {ongletsStock}
      <TitrePage eyebrow="Inventaires & mouvements" title="Gestion des stocks" description="Suivez vos stocks en temps réel et gérez vos mouvements facilement." actions={<><Bouton variant="secondary" icon={<RefreshCw className={actualisationEnCours ? 'stock-refresh-icon stock-refresh-icon--active' : 'stock-refresh-icon'} />} disabled={actualisationEnCours} onClick={() => void actualiserDonnees()}>{actualisationEnCours ? 'Actualisation…' : 'Actualiser'}</Bouton><Bouton icon={<Plus />} disabled={!activeStore || activeStore === TOUS_MAGASINS || (!peutRecevoir && !peutAjuster)} onClick={() => afficherDialog('movement')}>Nouveau mouvement</Bouton></>} />
      <section className="stats-grid stock-stats">
        <CarteStatistique label="Références suivies" value={String(resources.products.length)} detail="Produits suivis" icon={Package} tone="blue" />
        <CarteStatistique label="Stock bas ou en rupture" value={String(basStock)} detail="À réapprovisionner" icon={ArrowDownLeft} tone="amber" />
        <CarteStatistique label="Mouvements affichés" value={String(visibleMovements.length)} detail="Historique local" icon={Boxes} tone="sky" />
        <CarteStatistique label="Transferts en transit" value={String(enAttenteTransfers.length)} detail="Réception à confirmer" icon={ArrowLeftRight} tone="green" />
      </section>
      <div className="stock-actions">
        <span className="stock-refresh-note">Actualisation automatique chaque minute</span>
        <Bouton variant="secondary" icon={<ClipboardCheck />} disabled={!activeStore || activeStore === TOUS_MAGASINS || !peutAjuster} onClick={() => afficherDialog('inventory')}>Lancer un inventaire</Bouton>
        <Bouton variant="secondary" icon={<ArrowLeftRight />} disabled={!activeStore || activeStore === TOUS_MAGASINS || !peutRecevoir || transfertDestinations.length === 0} onClick={() => afficherDialog('transfer')}>Transférer du stock</Bouton>
      </div>
      {activeStore === TOUS_MAGASINS && <p className="stock-api-note">Sélectionnez un magasin précis pour créer un mouvement, un inventaire ou un transfert.</p>}
      {enAttenteTransfers.length > 0 && (
        <section className="transfer-inbox">
          <div><strong>Transferts en attente de réception</strong><span>Confirmez l’arrivée physique des marchandises.</span></div>
          {enAttenteTransfers.map((transfert) => <div className="transfer-inbox-row" key={transfert.id}>
            <span><b>{String(transfert.product)}</b><small>{formaterQuantite(String(transfert.quantity))} article(s) · {String(transfert.store)} → {String(transfert.destination)}</small></span>
            <Bouton size="small" disabled={activeStore === TOUS_MAGASINS} onClick={() => confirmerTransfert(transfert)}>Confirmer réception</Bouton>
          </div>)}
        </section>
      )}
      {magasinActif && activeStore !== DEPOT_CENTRAL && activeStore !== TOUS_MAGASINS && peutRecevoirTransfertDepot && (
        <ReceptionsTransfertsDepot key={magasinActif.id} storeId={Number(magasinActif.id)} />
      )}
      <div className="stock-filter">
        <label className="search-field">
          <Search aria-hidden="true" />
          <span className="sr-only">Rechercher un produit ou mouvement</span>
          <input value={search} onChange={(evenement) => setSearch(evenement.target.value)} placeholder="Rechercher un produit, une référence…" />
        </label>
        <label className="stock-category-filter">
          <span className="sr-only">Filtrer par catégorie</span>
          <select value={categoryFilter} onChange={(evenement) => setCategoryFilter(evenement.target.value)}>
            {inventoryCategories.map((category) => <option key={category}>{category}</option>)}
          </select>
        </label>
        <span className="stock-results-count">{inventoryFilter === 'history' ? visibleMovements.length : inventoryFilter === 'inventories' ? inventoryHistoryRows.length : inventoryRows.length} résultat(s)</span>
      </div>
      <div className="stock-view-tabs" role="group" aria-label="Filtrer les stocks">
        <button type="button" className={inventoryFilter === 'all' ? 'stock-view-tab stock-view-tab--active' : 'stock-view-tab'} aria-pressed={inventoryFilter === 'all'} onClick={() => setInventoryFilter('all')}><Package aria-hidden="true" /> Tous les stocks</button>
        <button type="button" className={inventoryFilter === 'low' ? 'stock-view-tab stock-view-tab--active' : 'stock-view-tab'} aria-pressed={inventoryFilter === 'low'} onClick={() => setInventoryFilter('low')}><CircleAlert aria-hidden="true" /> Stock faible <span>{categorieStockBas}</span></button>
        <button type="button" className={inventoryFilter === 'out' ? 'stock-view-tab stock-view-tab--active' : 'stock-view-tab'} aria-pressed={inventoryFilter === 'out'} onClick={() => setInventoryFilter('out')}><CircleAlert aria-hidden="true" /> Ruptures de stock <span>{ruptureStock}</span></button>
        <button type="button" className={inventoryFilter === 'history' ? 'stock-view-tab stock-view-tab--active' : 'stock-view-tab'} aria-pressed={inventoryFilter === 'history'} onClick={() => setInventoryFilter('history')}><History aria-hidden="true" /> Mouvements & historique</button>
        <button type="button" className={inventoryFilter === 'inventories' ? 'stock-view-tab stock-view-tab--active' : 'stock-view-tab'} aria-pressed={inventoryFilter === 'inventories'} onClick={() => setInventoryFilter('inventories')}><ClipboardCheck aria-hidden="true" /> Inventaires réalisés</button>
      </div>
      {inventoryFilter === 'history' ? (
        <TableauDonnees columns={columns} rows={visibleMovements} onView={(record) => navigate(`/details/stock-movement/${record.id}`, {
          state: {
            record,
            title: `Mouvement ${String(record.id)}`,
            description: 'Historique complet du mouvement de stock.',
            fields: columns,
            backTo: `/stock?section=inventaire&filter=history&q=${encodeURIComponent(search)}`,
          },
        })} />
      ) : inventoryFilter === 'inventories' ? (
        <TableauDonnees
          columns={[
            { key: 'reference', label: 'Référence' },
            { key: 'date', label: 'Date' },
            { key: 'store', label: 'Magasin' },
            { key: 'responsible', label: 'Responsable' },
            { key: 'validatedBy', label: 'Validé par' },
            { key: 'productCount', label: 'Produits comptés' },
            { key: 'reason', label: 'Motif' },
            { key: 'status', label: 'Statut' },
          ]}
          rows={inventoryHistoryRows}
          onView={(row) => {
            const inventory = inventories.find((item) => String(item.id) === row.id)
            if (!inventory) return
            navigate(`/details/inventory/${inventory.id}`, {
              state: {
                record: inventory,
                title: `Inventaire ${inventory.count_number}`,
                description: `${inventory.store_name} · ${inventory.lines.length} produit(s) compté(s)`,
                fields: [
                  { key: 'status', label: 'Statut' },
                  { key: 'created_by_name', label: 'Responsable' },
                  { key: 'validated_by_name', label: 'Validé par' },
                  { key: 'started_at', label: 'Commencé le' },
                  { key: 'completed_at', label: 'Terminé le' },
                  { key: 'validated_at', label: 'Validé le' },
                  { key: 'notes', label: 'Motif' },
                  { key: 'lines', label: 'Produits comptés' },
                ],
                backTo: `/stock?section=inventaire&filter=inventories&q=${encodeURIComponent(search)}`,
              },
            })
          }}
          emptyTitle={inventoriesLoading ? 'Chargement des inventaires…' : inventoriesError ? 'Inventaires indisponibles' : 'Aucun inventaire réalisé'}
          emptyDescription={inventoriesError ? 'Réessayez après avoir vérifié la connexion au serveur.' : 'Les inventaires validés apparaîtront ici avec leur responsable.'}
        />
      ) : <TableauDonnees
        columns={inventoryColumns}
        rows={inventoryRows}
        onView={(record) => navigate(`/details/stock-item/${record.id}`, {
          state: {
            record,
            title: String(record.name ?? record.id),
            description: 'Détail du produit et de son stock.',
            fields: inventoryColumns,
            backTo: `/stock?section=inventaire&filter=${inventoryFilter}&q=${encodeURIComponent(search)}`,
          },
        })}
        emptyTitle="Aucun produit trouvé"
        emptyDescription="Modifiez la recherche ou les filtres de stock."
      />}
      {dialog === 'movement' && <FenetreModale title="Enregistrer un mouvement" description="Chaque entrée ou sortie locale exige un motif et ne peut pas créer de stock négatif." onClose={() => setDialog(null)}>
        <form className="form-grid" onSubmit={enregistrementMouvement}>
          <label className="form-field form-field--full"><span>Produit *</span><select value={productId} onChange={(evenement) => setProductId(evenement.target.value)}>{resources.products.map((article) => <option value={article.id} key={article.id}>{String(article.name)} · {formaterQuantite(String(article.stock))} {String(article.unit)}</option>)}</select></label>
          <label className="form-field"><span>Type *</span><select value={movementType} onChange={(evenement) => setMovementType(evenement.target.value)}>{peutRecevoir && <option>Entrée</option>}{peutAjuster && <><option>Sortie</option><option>Casse</option><option>Péremption</option><option>Ajustement</option></>}</select></label>
          <label className="form-field"><span>Quantité *</span><input type="number" step="1" min="1" required value={quantity} onChange={(evenement) => setQuantity(evenement.target.value)} /></label>
          <label className="form-field form-field--full"><span>Motif *</span><input required value={reason} onChange={(evenement) => setReason(evenement.target.value)} /></label>
          <div className="form-actions"><Bouton type="button" variant="secondary" onClick={() => setDialog(null)}>Annuler</Bouton><Bouton type="submit">Enregistrer le mouvement</Bouton></div>
        </form>
      </FenetreModale>}
      {dialog === 'inventory' && <FenetreModale title="Compter le stock" description="Le comptage et son éventuel écart sont enregistrés dans l’historique." onClose={() => setDialog(null)}>
        <form className="form-grid" onSubmit={enregistrementInventaire}>
          <label className="form-field form-field--full"><span>Produit *</span><select value={productId} onChange={(evenement) => setProductId(evenement.target.value)}>{resources.products.map((article) => <option value={article.id} key={article.id}>{String(article.name)} · système : {formaterQuantite(String(article.stock))} {String(article.unit)}</option>)}</select></label>
          <label className="form-field form-field--full"><span>Quantité comptée *</span><input type="number" min="0" step="1" required value={countedQuantity} onChange={(evenement) => setCountedQuantity(evenement.target.value)} /></label>
          <label className="form-field form-field--full"><span>Motif / référence d’inventaire *</span><input required value={reason} onChange={(evenement) => setReason(evenement.target.value)} /></label>
          <div className={`inventory-difference ${compteDifference === 0 ? '' : 'inventory-difference--changed'}`}>Écart calculé : {compteDifference > 0 ? '+' : ''}{compteDifference || 0} {String(produit?.unit ?? 'unité')}{compteDifference !== 0 && ' · la confirmation est requise'}</div>
          <div className="form-actions"><Bouton type="button" variant="secondary" onClick={() => setDialog(null)}>Annuler</Bouton><Bouton type="submit">Valider le comptage</Bouton></div>
        </form>
      </FenetreModale>}
      {dialog === 'transfer' && <FenetreModale title="Transfert entre magasins" description="Le transfert reste en transit jusqu’à confirmation de réception à destination." onClose={() => setDialog(null)}>
        <form className="form-grid" onSubmit={expedierTransfert}>
          <label className="form-field form-field--full"><span>Produit *</span><select value={productId} onChange={(evenement) => setProductId(evenement.target.value)}>{resources.products.map((article) => <option value={article.id} key={article.id}>{String(article.name)} · {formaterQuantite(String(article.stock))} {String(article.unit)} disponibles</option>)}</select></label>
          <label className="form-field"><span>Magasin de départ</span><input value={activeStore === TOUS_MAGASINS ? '—' : activeStore} readOnly /></label>
          <label className="form-field"><span>Magasin destinataire *</span><select value={selectionneDestination} onChange={(evenement) => setDestination(evenement.target.value)}>{transfertDestinations.map((magasin) => <option key={magasin.id}>{String(magasin.name)}</option>)}</select></label>
          <label className="form-field"><span>Quantité expédiée *</span><input type="number" min="1" step="1" required value={quantity} onChange={(evenement) => setQuantity(evenement.target.value)} /></label>
          <label className="form-field"><span>Motif *</span><input required value={reason} onChange={(evenement) => setReason(evenement.target.value)} /></label>
          <div className="stock-api-note form-field--full">Le stock source est débité à l’expédition et le stock destinataire à la réception.</div>
          <div className="form-actions"><Bouton type="button" variant="secondary" onClick={() => setDialog(null)}>Annuler</Bouton><Bouton type="submit">Expédier le transfert</Bouton></div>
        </form>
      </FenetreModale>}
    </div>
  )
}
