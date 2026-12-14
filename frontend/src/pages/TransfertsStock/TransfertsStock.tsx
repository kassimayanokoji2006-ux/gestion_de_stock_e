import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ArrowLeftRight, RefreshCw } from 'lucide-react'
import Bouton from '../../composants/commun/Bouton'
import TitrePage from '../../composants/commun/TitrePage'
import { useApp } from '../../contextes/utiliserApplication'
import { apiClient } from '../../services/api'
import { formaterQuantite } from '../../utilitaires/formatage'
import './TransfertsStock.css'

type Emplacement = { id: number; type: 'store' | 'central'; name: string }
type ProduitLieu = { id: number; code: string; name: string; unit: string; locations: Array<Emplacement & { assigned: boolean; stock: string }> }
type ProduitTransferable = ProduitLieu & { sourceStock: string }
type Availability = { locations: Emplacement[]; products: ProduitLieu[] }
type TransferItem = { product: number; product_code: string; product_name: string; quantity_sent: string; quantity_received: string | null }
type StoreTransfer = {
  id: number; transfer_number: string; status: string; source_store_name: string; destination_store_name: string
  shipped_at: string; created_by_name?: string; created_by: number; items: TransferItem[]
}
type TransferRow = {
  id: string; apiId: number; family: 'store'; number: string
  date: string; products: string; quantity: number; source: string; destination: string
  user: string; status: string
}

function dateLabel(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Date inconnue' : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(date)
}

export default function TransfertsStock() {
  const { activeStore, hasPermission, notify, refreshData } = useApp()
  const canManageStores = hasPermission('Ajuster le stock et valider les inventaires')

  const [availability, setAvailability] = useState<Availability>({ locations: [], products: [] })
  const [history, setHistory] = useState<TransferRow[]>([])
  const [sourceId, setSourceId] = useState('')
  const sourceIdRef = useRef('')
  const sourceSelectedManuallyRef = useRef(false)
  const [destinationId, setDestinationId] = useState('')
  const [productId, setProductId] = useState('')
  const [quantity, setQuantity] = useState('')
  const [reason, setReason] = useState('Rééquilibrage du stock')
  const [search, setSearch] = useState('')
  const [locationFilter, setLocationFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const pageSize = 10
  const selectableLocations = availability.locations.filter((location) => location.type === 'store')

  const load = useCallback(async () => {
    try {
      let availabilityData: Availability
      try {
        const availabilityResponse = await apiClient.get<Availability>('/product-availability/')
        availabilityData = availabilityResponse.data
      } catch {
        const [storesResponse, productsResponse, stockResponse] = await Promise.all([
          apiClient.get<Array<{ id: number; name: string; status: string }>>('/stores/'),
          apiClient.get<Array<{ id: number; code: string; name: string; unit?: string; status?: string }>>('/products/'),
          apiClient.get<Array<{ store: number; product: number; on_hand_quantity: string; is_active?: boolean }>>('/store-products/'),
        ])
        const locations: Emplacement[] = storesResponse.data
          .filter((store) => store.status === 'active')
          .map((store) => ({ id: store.id, type: 'store', name: store.name }))
        const products: ProduitLieu[] = productsResponse.data
          .filter((product) => product.status !== 'inactive')
          .map((product) => ({
            id: product.id,
            code: product.code,
            name: product.name,
            unit: product.unit || 'unité',
            locations: locations.map((location) => {
              const stock = stockResponse.data.find((row) => row.store === location.id && row.product === product.id)
              return {
                ...location,
                assigned: stock ? stock.is_active !== false : false,
                stock: stock ? String(stock.on_hand_quantity) : '0',
              }
            }),
          }))
        availabilityData = { locations, products }
      }
      setAvailability(availabilityData)
      const requests: Array<Promise<{ data: unknown[] }>> = []
      if (canManageStores) requests.push(apiClient.get('/stock-transfers/'))
      const responses = await Promise.all(requests)
      let index = 0
      const storeRows = canManageStores ? responses[index++].data as StoreTransfer[] : []
      const combined: TransferRow[] = [
        ...storeRows.map((row) => ({
          id: `store-${row.id}`, apiId: row.id, family: 'store' as const, number: row.transfer_number,
          date: row.shipped_at, products: row.items.map((item) => item.product_name).join(', '),
          quantity: row.items.reduce((sum, item) => sum + Number(item.quantity_sent), 0),
          source: row.source_store_name, destination: row.destination_store_name,
          user: row.created_by_name || `Utilisateur #${row.created_by}`, status: row.status,
        })),
      ]
      setHistory(combined)
      const stores = availabilityData.locations.filter((row) => row.type === 'store')
      const activeLocation = stores.find((store) => store.name === activeStore) ?? stores[0]
      const defaultSourceKey = activeLocation ? `${activeLocation.type}:${activeLocation.id}` : ''
      const currentSourceId = sourceIdRef.current
      const nextSourceKey = sourceSelectedManuallyRef.current
        && stores.some((store) => `${store.type}:${store.id}` === currentSourceId)
        ? currentSourceId
        : defaultSourceKey
      const destinationLocation = stores.find((store) => `${store.type}:${store.id}` !== nextSourceKey) ?? null
      const destinationKey = destinationLocation ? `${destinationLocation.type}:${destinationLocation.id}` : ''
      sourceIdRef.current = nextSourceKey
      setSourceId(nextSourceKey)
      setDestinationId((current) => stores.some((store) => `${store.type}:${store.id}` === current && `${store.type}:${store.id}` !== nextSourceKey)
        ? current
        : destinationKey)
      setProductId('')
    } catch {
      setError('Impossible de charger les stocks et transferts. Vérifiez vos droits et réessayez.')
    } finally {
      setLoading(false)
    }
  }, [activeStore, canManageStores])

  // load updates state only after its API requests complete.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load() }, [load])

  function reload() {
    setLoading(true)
    setError('')
    void load()
  }

  const source = availability.locations.find((location) => `${location.type}:${location.id}` === sourceId)
  const destination = availability.locations.find((location) => `${location.type}:${location.id}` === destinationId)
  const sourceProductStock = availability.products.find((product) => String(product.id) === productId)?.locations
    .find((location) => location.type === source?.type && location.id === source?.id)
  const eligibleProducts: ProduitTransferable[] = availability.products.flatMap((product) => {
    const stock = product.locations.find((location) => location.type === source?.type && location.id === source?.id)
    return stock && Number.isFinite(Number(stock.stock)) && Number(stock.stock) > 0
      ? [{ ...product, sourceStock: stock.stock }]
      : []
  })
  const displayedHistory = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('fr')
    return history.filter((row) => {
      const matchesSearch = !query || [row.number, row.products, row.source, row.destination, row.user]
        .some((value) => value.toLocaleLowerCase('fr').includes(query))
      const matchesLocation = !locationFilter || row.source === locationFilter || row.destination === locationFilter
      const matchesStatus = !statusFilter || row.status === statusFilter
      return matchesSearch && matchesLocation && matchesStatus
    })
  }, [history, locationFilter, search, statusFilter])
  const pageCount = Math.max(1, Math.ceil(displayedHistory.length / pageSize))
  const pageRows = displayedHistory.slice((page - 1) * pageSize, page * pageSize)

  function updateSource(value: string) {
    sourceSelectedManuallyRef.current = true
    sourceIdRef.current = value
    setSourceId(value)
    if (value === destinationId) {
      const nextDestination = selectableLocations.find((location) => `${location.type}:${location.id}` !== value)
      setDestinationId(nextDestination ? `${nextDestination.type}:${nextDestination.id}` : '')
    }
    setProductId('')
    setQuantity('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const amount = Number(quantity)
    if (!source || !destination || source.id === destination.id || !productId || !Number.isFinite(amount) || amount <= 0 || !reason.trim()) {
      notify('Transfert à vérifier', 'Choisissez deux emplacements différents, un produit, une quantité positive et un motif.', 'error')
      return
    }
    if (amount > Number(sourceProductStock?.stock ?? 0)) {
      notify('Stock insuffisant', `${sourceProductStock?.stock ?? 0} ${availability.products.find((row) => row.id === Number(productId))?.unit ?? ''} disponible à la source.`, 'error')
      return
    }
    const product = availability.products.find((row) => String(row.id) === productId)
    if (!product) return
    const summary = `Confirmer ${amount} ${product.unit} de ${product.name} : ${source.name} → ${destination.name} ?`
    if (!window.confirm(summary)) return
    setSaving(true)
    try {
      const items = [{ product: Number(productId), quantity: String(amount) }]
      await apiClient.post('/stock-transfers/dispatch/', {
        source_store: source.id, destination_store: destination.id, reason: reason.trim(), items,
      })
      await refreshData()
      setQuantity('')
      notify('Transfert enregistré', 'Le stock source a été débité. La réception destination reste à confirmer.', 'success')
      await load()
    } catch {
      notify('Transfert refusé', 'Le serveur a refusé le transfert. Vérifiez les autorisations et le stock disponible.', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function receive(row: TransferRow) {
    if (!window.confirm(`Confirmer la réception du transfert ${row.number} à ${row.destination} ?`)) return
    setSaving(true)
    try {
      await apiClient.post(`/stock-transfers/${row.apiId}/receive/`)
      await refreshData()
      notify('Réception confirmée', `${row.number} a été réceptionné à ${row.destination}.`, 'success')
      await load()
    } catch {
      notify('Réception refusée', 'Vérifiez votre autorisation et le statut du transfert.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="transfers-page">
      <TitrePage eyebrow="Gestion des stocks" title="Transfert de stock" description="Déplacez des quantités entre magasins sans créer de vente ni d’achat." actions={<Bouton variant="secondary" icon={<RefreshCw />} disabled={loading} onClick={reload}>{loading ? 'Actualisation…' : 'Actualiser'}</Bouton>} />
      {error && <p className="transfers-error" role="alert">{error}</p>}
      <section className="transfer-form-panel">
        <form className="transfer-form" onSubmit={(event) => void submit(event)}>
          <label><span>Emplacement source</span><select required value={sourceId} onChange={(event) => updateSource(event.target.value)}><option value="">Choisir</option>{selectableLocations.map((location) => <option key={`${location.type}-${location.id}`} value={`${location.type}:${location.id}`}>{location.name}</option>)}</select></label>
          <label><span>Emplacement destination</span><select required value={destinationId} onChange={(event) => setDestinationId(event.target.value)}><option value="">Choisir</option>{selectableLocations.map((location) => <option key={`${location.type}-${location.id}`} value={`${location.type}:${location.id}`} disabled={location.id === source?.id && location.type === source.type}>{location.name}</option>)}</select></label>
          <label className="transfer-field-wide"><span>Produit disponible au magasin source</span><select required value={productId} onChange={(event) => setProductId(event.target.value)}><option value="">Choisir un produit disponible</option>{eligibleProducts.map((product) => <option key={product.id} value={product.id}>{product.code} · {product.name} · {formaterQuantite(Number(product.sourceStock))} {product.unit}</option>)}</select>{eligibleProducts.length === 0 && <small>{source ? 'Aucun produit actif avec un stock positif dans ce magasin.' : 'Choisissez un magasin source pour afficher ses produits disponibles.'}</small>}</label>
          <div className="transfer-available"><span>Disponible à la source</span><strong>{formaterQuantite(Number(sourceProductStock?.stock ?? 0))} {availability.products.find((row) => row.id === Number(productId))?.unit ?? ''}</strong></div>
          <label><span>Quantité</span><input type="number" min="0.001" step="0.001" max={sourceProductStock?.stock} required value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label>
          <label className="transfer-field-wide"><span>Motif</span><input maxLength={500} required value={reason} onChange={(event) => setReason(event.target.value)} /></label>
          <div className="transfer-summary"><strong>Résumé</strong><span>{source?.name ?? 'Source'} → {destination?.name ?? 'Destination'} · {availability.products.find((row) => String(row.id) === productId)?.name ?? 'Produit'} · {quantity || '0'} {availability.products.find((row) => row.id === Number(productId))?.unit ?? ''}</span></div>
          <div className="transfer-submit"><Bouton type="submit" icon={<ArrowLeftRight />} disabled={saving || loading || !source || !destination || source.id === destination.id}>{saving ? 'Enregistrement…' : 'Confirmer le transfert'}</Bouton></div>
        </form>
      </section>
      <section className="transfer-history-section">
        <div className="transfer-section-heading"><div><h2>Historique des transferts</h2><p>{displayedHistory.length} opération(s)</p></div></div>
        <div className="transfer-filters">
          <label><span>Recherche</span><input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Produit, référence, utilisateur…" /></label>
          <label><span>Emplacement</span><select value={locationFilter} onChange={(event) => { setLocationFilter(event.target.value); setPage(1) }}><option value="">Tous</option>{availability.locations.map((location) => <option key={`${location.type}-${location.id}`} value={location.name}>{location.name}</option>)}</select></label>
          <label><span>Statut</span><select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1) }}><option value="">Tous</option><option value="in_transit">En transit</option><option value="received">Réceptionné</option></select></label>
        </div>
        {loading && history.length === 0 ? <p className="transfer-empty">Chargement de l’historique…</p> : pageRows.length === 0 ? <p className="transfer-empty">Aucun transfert ne correspond à ces filtres.</p> : (
          <div className="transfer-table-scroll"><table className="transfer-table"><thead><tr><th>Date / référence</th><th>Produit</th><th>Quantité</th><th>Source</th><th>Destination</th><th>Utilisateur</th><th>Statut</th><th /></tr></thead><tbody>
            {pageRows.map((row) => {
              const mayReceive = row.status === 'in_transit' && (
                (canManageStores && row.destination === activeStore)
              )
              return <tr key={row.id}><td><strong>{row.number}</strong><small>{dateLabel(row.date)}</small></td><td>{row.products}</td><td>{formaterQuantite(row.quantity)}</td><td>{row.source}</td><td>{row.destination}</td><td>{row.user}</td><td>{row.status === 'in_transit' ? 'En transit' : 'Réceptionné'}</td><td>{mayReceive && <Bouton size="small" disabled={saving} onClick={() => void receive(row)}>Réceptionner</Bouton>}</td></tr>
            })}
          </tbody></table></div>
        )}
        <div className="transfer-pagination"><span>Page {page} / {pageCount}</span><div><Bouton variant="secondary" size="small" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Précédent</Bouton><Bouton variant="secondary" size="small" disabled={page >= pageCount} onClick={() => setPage((current) => current + 1)}>Suivant</Bouton></div></div>
      </section>
    </div>
  )
}
