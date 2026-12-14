import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, RefreshCw } from 'lucide-react'
import Bouton from '../../composants/commun/Bouton'
import { useNavigate } from 'react-router-dom'
import TitrePage from '../../composants/commun/TitrePage'
import { useApp } from '../../contextes/utiliserApplication'
import { apiClient } from '../../services/api'
import { formaterQuantite } from '../../utilitaires/formatage'
import './EntreesSorties.css'

type Emplacement = { id: number; type: 'store' | 'central'; name: string }
type ProduitLieu = { id: number; code: string; name: string; unit: string; locations: Array<Emplacement & { assigned: boolean; stock: string }> }
type Availability = { locations: Emplacement[]; products: ProduitLieu[] }
type StoreMovement = {
  id: number; store: number; product: number; movement_type: string; quantity_delta: string; reason: string | null
  occurred_at: string; created_by: number; created_by_name?: string; product_name?: string; product_code?: string
  product_name_snapshot?: string; product_code_snapshot?: string; purchase_item?: number | null; sale_item?: number | null
  transfer_item?: number | null
}
type CentralMovement = {
  id: number; product: number; product_name: string; product_code: string; movement_type: string
  quantity_delta: string; reason: string; occurred_at: string; actor_name: string; receipt_number?: string | null
  transfer_number?: string | null
}
type HistoryRow = {
  id: string; date: string; type: 'Entrée' | 'Sortie'; productId: number; product: string; code: string
  quantity: number; locationId: string; location: string; motive: string; comment: string; user: string; reference: string
}

const motives = ['Don', 'Cadeau', 'Correction', 'Perte', 'Produit offert', 'Retour', 'Consommation interne', 'Autre']
const pageSize = 10

function dateLabel(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Date inconnue' : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(date)
}

function splitReason(value: string | null | undefined) {
  const [motive, ...comment] = String(value ?? 'Autre').split(' · ')
  return { motive, comment: comment.join(' · ') }
}

export default function EntreesSorties() {
  const { hasPermission, notify, refreshData } = useApp()
  const navigate = useNavigate()
  const canStore = hasPermission('Ajuster le stock et valider les inventaires')
  const canManageCentral = hasPermission('Gérer le stock du dépôt')
  const canCentral = canManageCentral || hasPermission('Consulter les mouvements du dépôt') || hasPermission('Créer un transfert du dépôt')
  const [availability, setAvailability] = useState<Availability>({ locations: [], products: [] })
  const [history, setHistory] = useState<HistoryRow[]>([])
  const [kind, setKind] = useState<'Entrée' | 'Sortie'>('Entrée')
  const [motive, setMotive] = useState(motives[0])
  const [locationKey, setLocationKey] = useState('')
  const [productId, setProductId] = useState('')
  const [quantity, setQuantity] = useState('')
  const [comment, setComment] = useState('')
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [productFilter, setProductFilter] = useState('')
  const [locationFilter, setLocationFilter] = useState('')
  const [motiveFilter, setMotiveFilter] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const available = await apiClient.get<Availability>('/product-availability/')
      setAvailability(available.data)
      const requests: Array<Promise<{ data: unknown[] }>> = []
      if (canStore) requests.push(apiClient.get('/stock-movements/'))
      if (canCentral) requests.push(apiClient.get('/central-warehouse/movements/'))
      const responses = await Promise.all(requests)
      let index = 0
      const storeRows = canStore ? responses[index++].data as StoreMovement[] : []
      const centralRows = canCentral ? responses[index].data as CentralMovement[] : []
      const productById = new Map(available.data.products.map((product) => [product.id, product]))
      const locationById = new Map(available.data.locations.filter((location) => location.type === 'store').map((location) => [location.id, location]))
      const storeHistory = storeRows
        .filter((row) => !['sale', 'transfer_in', 'transfer_out'].includes(row.movement_type) && !row.purchase_item && !row.sale_item && !row.transfer_item)
        .map((row): HistoryRow => {
          const product = productById.get(row.product)
          const reasonParts = splitReason(row.reason)
          const quantity = Number(row.quantity_delta)
          return {
            id: `store-${row.id}`, date: row.occurred_at, type: quantity >= 0 ? 'Entrée' : 'Sortie',
            productId: row.product, product: product?.name ?? row.product_name ?? 'Produit',
            code: product?.code ?? row.product_code ?? '', quantity: Math.abs(quantity),
            locationId: `store:${row.store}`, location: locationById.get(row.store)?.name ?? 'Magasin',
            motive: reasonParts.motive, comment: reasonParts.comment, user: row.created_by_name || `Utilisateur #${row.created_by}`,
            reference: `MVT-${row.id}`,
          }
        })
      const centralHistory = centralRows
        .filter((row) => row.movement_type === 'adjustment' && !row.receipt_number && !row.transfer_number)
        .map((row): HistoryRow => {
          const reasonParts = splitReason(row.reason)
          const quantity = Number(row.quantity_delta)
          return {
            id: `central-${row.id}`, date: row.occurred_at, type: quantity >= 0 ? 'Entrée' : 'Sortie',
            productId: row.product, product: row.product_name, code: row.product_code,
            quantity: Math.abs(quantity), locationId: 'central:1', location: 'Dépôt central',
            motive: reasonParts.motive, comment: reasonParts.comment, user: row.actor_name,
            reference: `MVT-DC-${row.id}`,
          }
        })
      setHistory([...storeHistory, ...centralHistory].sort((a, b) => b.date.localeCompare(a.date)))
      setLocationKey((current) => current || `${available.data.locations[0]?.type}:${available.data.locations[0]?.id}`)
      setProductId((current) => current || String(available.data.products[0]?.id ?? ''))
    } catch {
      setError('Impossible de charger les mouvements. Vérifiez vos droits et réessayez.')
    } finally {
      setLoading(false)
    }
  }, [canCentral, canStore])

  useEffect(() => { void Promise.resolve().then(load) }, [load])

  const selectedLocation = availability.locations.find((row) => `${row.type}:${row.id}` === locationKey)
  const selectedProduct = availability.products.find((row) => String(row.id) === productId)
  const locationStock = selectedProduct?.locations.find((row) => row.type === selectedLocation?.type && row.id === selectedLocation.id)
  const eligibleProducts = availability.products.filter((product) => product.locations.some((row) => (
    row.type === selectedLocation?.type && row.id === selectedLocation.id && row.assigned
  )))

  const filteredHistory = useMemo(() => history.filter((row) => {
    const query = search.trim().toLocaleLowerCase('fr')
    const matchesSearch = !query || [row.product, row.code, row.location, row.motive, row.comment, row.user, row.reference]
      .some((value) => value.toLocaleLowerCase('fr').includes(query))
    const date = row.date.slice(0, 10)
    return matchesSearch
      && (!typeFilter || row.type === typeFilter)
      && (!productFilter || String(row.productId) === productFilter)
      && (!locationFilter || row.locationId === locationFilter)
      && (!motiveFilter || row.motive === motiveFilter)
      && (!fromDate || date >= fromDate)
      && (!toDate || date <= toDate)
  }), [fromDate, history, locationFilter, motiveFilter, productFilter, search, toDate, typeFilter])
  const pageCount = Math.max(1, Math.ceil(filteredHistory.length / pageSize))
  const pageRows = filteredHistory.slice((page - 1) * pageSize, page * pageSize)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const amount = Number(quantity)
    if (!selectedLocation || !selectedProduct || !locationStock?.assigned || !Number.isFinite(amount) || amount <= 0 || !motive) {
      notify('Mouvement à vérifier', 'Choisissez un emplacement affecté, un produit et une quantité positive.', 'error')
      return
    }
    if (kind === 'Sortie' && amount > Number(locationStock.stock)) {
      notify('Stock insuffisant', `${locationStock.stock} ${selectedProduct.unit} disponible(s) dans cet emplacement.`, 'error')
      return
    }
    const note = `${motive}${comment.trim() ? ` · ${comment.trim()}` : ''}`
    if (kind === 'Sortie' && !window.confirm(`Confirmer la sortie de ${amount} ${selectedProduct.unit} de ${selectedProduct.name} à ${selectedLocation.name} ?`)) return
    setSaving(true)
    try {
      const delta = kind === 'Entrée' ? amount : -amount
      if (selectedLocation.type === 'central') {
        await apiClient.post('/central-warehouse/adjust/', { product: selectedProduct.id, quantity_delta: String(delta), reason: note })
      } else {
        const movementType = kind === 'Entrée'
          ? motive === 'Retour' ? 'return' : 'receipt'
          : ['Perte', 'Produit endommagé'].includes(motive) ? 'damage' : 'adjustment'
        await apiClient.post('/stock-movements/record/', {
          store: selectedLocation.id, product: selectedProduct.id, movement_type: movementType,
          quantity_delta: String(delta), unit_cost: 0, reason: note, occurred_at: new Date().toISOString(),
        })
      }
      await refreshData()
      setQuantity('')
      setComment('')
      notify(`${kind} enregistrée`, 'Le stock et son historique ont été mis à jour sans créer d’achat ni de vente.', 'success')
      await load()
    } catch {
      notify('Mouvement refusé', 'Le serveur a refusé la modification. Vérifiez le stock et vos autorisations.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="stock-movements-page">
      <TitrePage eyebrow="Gestion des stocks" title="Entrées / Sorties" description="Enregistrez les mouvements internes sans les confondre avec les achats ou les ventes." actions={<Bouton variant="secondary" icon={<RefreshCw />} disabled={loading} onClick={() => void load()}>{loading ? 'Actualisation…' : 'Actualiser'}</Bouton>} />
      {error && <p className="movement-error" role="alert">{error}</p>}
      <section className="movement-entry-section">
        <form className="movement-form" onSubmit={(event) => void submit(event)}>
          <div className="movement-kind-control" role="group" aria-label="Type de mouvement">
            <button type="button" className={kind === 'Entrée' ? 'is-selected movement-in' : ''} aria-pressed={kind === 'Entrée'} onClick={() => setKind('Entrée')}><ArrowDownToLine aria-hidden="true" />Entrée</button>
            <button type="button" className={kind === 'Sortie' ? 'is-selected movement-out' : ''} aria-pressed={kind === 'Sortie'} onClick={() => setKind('Sortie')}><ArrowUpFromLine aria-hidden="true" />Sortie</button>
          </div>
          <label><span>Motif</span><select value={motive} onChange={(event) => setMotive(event.target.value)}>{motives.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label><span>Emplacement</span><select required value={locationKey} onChange={(event) => { setLocationKey(event.target.value); setProductId('') }}><option value="">Choisir un emplacement</option>{availability.locations.map((location) => <option key={`${location.type}:${location.id}`} value={`${location.type}:${location.id}`}>{location.name}</option>)}</select></label>
          <label className="movement-field-wide"><span>Produit</span><select required value={productId} onChange={(event) => setProductId(event.target.value)}><option value="">Choisir un produit affecté</option>{eligibleProducts.map((product) => <option key={product.id} value={product.id}>{product.code} · {product.name}</option>)}</select></label>
          <div className="movement-stock-note"><span>Stock disponible</span><strong>{formaterQuantite(Number(locationStock?.stock ?? 0))} {selectedProduct?.unit ?? ''}</strong></div>
          <label><span>Quantité</span><input type="number" min="0.001" step="0.001" max={kind === 'Sortie' ? locationStock?.stock : undefined} required value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label>
          <label className="movement-field-wide"><span>Commentaire / justification</span><input maxLength={450} value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Précisez le contexte de l’opération" /></label>
          <div className="movement-form-submit"><Bouton type="submit" disabled={saving || loading || (selectedLocation?.type === 'central' && !canManageCentral)}>{saving ? 'Validation…' : 'Valider'}</Bouton></div>
        </form>
      </section>
      <section className="movement-history-section">
        <div className="movement-history-heading"><div><h2>Historique des entrées / sorties</h2><p>{filteredHistory.length} opération(s)</p></div></div>
        <div className="movement-filters">
          <label><span>Recherche</span><input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Produit, référence, motif, utilisateur…" /></label>
          <label><span>Type</span><select value={typeFilter} onChange={(event) => { setTypeFilter(event.target.value); setPage(1) }}><option value="">Entrées et sorties</option><option>Entrée</option><option>Sortie</option></select></label>
          <label><span>Produit</span><select value={productFilter} onChange={(event) => { setProductFilter(event.target.value); setPage(1) }}><option value="">Tous les produits</option>{availability.products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</select></label>
          <label><span>Emplacement</span><select value={locationFilter} onChange={(event) => { setLocationFilter(event.target.value); setPage(1) }}><option value="">Tous</option>{availability.locations.map((location) => <option key={`${location.type}:${location.id}`} value={`${location.type}:${location.id}`}>{location.name}</option>)}</select></label>
          <label><span>Motif</span><select value={motiveFilter} onChange={(event) => { setMotiveFilter(event.target.value); setPage(1) }}><option value="">Tous</option>{motives.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label><span>Du</span><input type="date" value={fromDate} onChange={(event) => { setFromDate(event.target.value); setPage(1) }} /></label>
          <label><span>Au</span><input type="date" value={toDate} onChange={(event) => { setToDate(event.target.value); setPage(1) }} /></label>
        </div>
        {loading && history.length === 0 ? <p className="movement-empty">Chargement de l’historique…</p> : pageRows.length === 0 ? <p className="movement-empty">Aucune opération ne correspond à ces filtres.</p> : (
          <div className="movement-table-scroll"><table className="movement-table"><thead><tr><th>Date / référence</th><th>Type</th><th>Produit</th><th>Quantité</th><th>Emplacement</th><th>Motif / commentaire</th><th>Utilisateur</th><th>Actions</th></tr></thead><tbody>
            {pageRows.map((row) => <tr key={row.id}><td><strong>{dateLabel(row.date)}</strong><small>{row.reference}</small></td><td><span className={`movement-type movement-type--${row.type === 'Entrée' ? 'in' : 'out'}`}>{row.type}</span></td><td><strong>{row.product}</strong><small>{row.code}</small></td><td>{formaterQuantite(row.quantity)}</td><td>{row.location}</td><td><strong>{row.motive}</strong><small>{row.comment || '—'}</small></td><td>{row.user}</td><td><Bouton size="small" variant="secondary" onClick={() => navigate(`/details/movement/${row.id}`, {
              state: {
                record: row,
                title: `Mouvement ${row.reference}`,
                description: 'Détail complet de l’entrée ou sortie.',
                fields: [
                  { key: 'date', label: 'Date' }, { key: 'type', label: 'Type' }, { key: 'product', label: 'Produit' },
                  { key: 'code', label: 'Référence produit' }, { key: 'quantity', label: 'Quantité' }, { key: 'location', label: 'Emplacement' },
                  { key: 'motive', label: 'Motif' }, { key: 'comment', label: 'Commentaire' }, { key: 'user', label: 'Utilisateur' },
                ],
                backTo: '/stock?section=mouvements',
              },
            })}>Voir</Bouton></td></tr>)}
          </tbody></table></div>
        )}
        <div className="movement-pagination"><span>Page {page} / {pageCount}</span><div><Bouton variant="secondary" size="small" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Précédent</Bouton><Bouton variant="secondary" size="small" disabled={page >= pageCount} onClick={() => setPage((current) => current + 1)}>Suivant</Bouton></div></div>
      </section>
    </div>
  )
}
