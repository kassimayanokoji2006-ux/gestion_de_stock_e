import { ArrowLeftRight, Boxes, Package, RefreshCw, Warehouse } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Bouton from '../../composants/commun/Bouton'
import TitrePage from '../../composants/commun/TitrePage'
import { useApp } from '../../contextes/utiliserApplication'
import { apiClient } from '../../services/api'
import { formaterArgent, formaterQuantite } from '../../utilitaires/formatage'
import './CentralWarehouse.css'

type StockDepot = {
  id: number
  product: number
  product_code: string
  product_name: string
  unit: string
  retail_price: string
  on_hand_quantity: string
  average_cost?: string
  updated_at: string
}

type MovementDepot = {
  id: number
  product_code: string
  product_name: string
  unit: string
  movement_type: 'receipt' | 'transfer_out' | 'adjustment'
  quantity_delta: string
  unit_cost?: string
  reason: string
  occurred_at: string
  actor_name: string
  receipt_number?: string
  transfer_number?: string
}

type DepotSummary = {
  id: number
  name: string
  product_count: number
  quantity: string
  stock_value?: string
  in_transit_quantity: string
}

type CatalogProduct = { id: number; code: string; name: string; unit: string }
type Supplier = { id: number; name: string }
type ReceiptLine = { product: string; quantity: string; unit_cost: string }

const movementLabels: Record<MovementDepot['movement_type'], string> = {
  receipt: 'Entrée fournisseur',
  transfer_out: 'Sortie vers magasin',
  adjustment: 'Ajustement',
}

function dateLabel(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Date inconnue' : new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'short', timeStyle: 'short',
  }).format(date)
}

export default function CentralWarehouse() {
  const { hasPermission, isOwner, notify } = useApp()
  const navigate = useNavigate()
  const peutCreerTransfert = isOwner || hasPermission('Créer un transfert du dépôt')
  const peutVoirStock = isOwner || hasPermission('Consulter le stock central') || hasPermission('Créer un transfert du dépôt')
  const peutVoirMouvements = isOwner || hasPermission('Consulter les mouvements du dépôt')
  const peutRecevoirAchat = isOwner || hasPermission('Réceptionner des achats au dépôt')
  const peutVoirCouts = isOwner || hasPermission('Voir prix d’achat et marges')
  const [summary, setSummary] = useState<DepotSummary | null>(null)
  const [stock, setStock] = useState<StockDepot[]>([])
  const [movements, setMovements] = useState<MovementDepot[]>([])
  const [catalog, setCatalog] = useState<CatalogProduct[]>([])
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [loadError, setLoadError] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [supplierId, setSupplierId] = useState('')
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [shippingCost, setShippingCost] = useState('0')
  const [lines, setLines] = useState<ReceiptLine[]>([{ product: '', quantity: '', unit_cost: '' }])

  const charger = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const [summaryResponse, stockResponse, movementResponse, catalogResponse, supplierResponse] = await Promise.all([
        apiClient.get<DepotSummary>('/central-warehouse/'),
        peutVoirStock ? apiClient.get<StockDepot[]>('/central-warehouse/stock/') : Promise.resolve({ data: [] as StockDepot[] }),
        peutVoirMouvements ? apiClient.get<MovementDepot[]>('/central-warehouse/movements/') : Promise.resolve({ data: [] as MovementDepot[] }),
        peutRecevoirAchat ? apiClient.get<CatalogProduct[]>('/central-warehouse/catalog/') : Promise.resolve({ data: [] as CatalogProduct[] }),
        peutRecevoirAchat ? apiClient.get<Supplier[]>('/suppliers/') : Promise.resolve({ data: [] as Supplier[] }),
      ])
      setSummary(summaryResponse.data)
      setStock(stockResponse.data)
      setMovements(movementResponse.data)
      setCatalog(catalogResponse.data)
      setSuppliers(supplierResponse.data)
      if (supplierResponse.data[0]) setSupplierId((current) => current || String(supplierResponse.data[0].id))
      if (stockResponse.data[0]) {
        setLines((current) => current.map((line, index) => index === 0 && !line.product
          ? { ...line, product: String(stockResponse.data[0].product) }
          : line))
      }
    } catch {
      setLoadError('Impossible de charger le dépôt central. Vérifie tes droits et la connexion au serveur.')
    } finally {
      setLoading(false)
    }
  }, [peutRecevoirAchat, peutVoirMouvements, peutVoirStock])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => active && charger())
    return () => { active = false }
  }, [charger])

  const stockValue = useMemo(() => stock.reduce((total, row) => (
    total + Number(row.on_hand_quantity) * Number(row.average_cost ?? 0)
  ), 0), [stock])

  function changerLigne(index: number, field: keyof ReceiptLine, value: string) {
    setLines((current) => current.map((line, lineIndex) => lineIndex === index ? { ...line, [field]: value } : line))
  }

  async function recevoirAchat(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const items = lines.filter((line) => line.product && Number(line.quantity) > 0).map((line) => ({
      product: Number(line.product), quantity: line.quantity, unit_cost: line.unit_cost,
    }))
    if (!supplierId || !items.length || items.length !== lines.length || new Set(items.map((item) => item.product)).size !== items.length) {
      notify('Réception incomplète', 'Choisis un fournisseur, un produit et une quantité valide pour chaque ligne.', 'error')
      return
    }
    setSaving(true)
    try {
      const response = await apiClient.post<{ receipt_number: string }>('/central-warehouse/receipts/', {
        supplier: Number(supplierId), supplier_invoice_number: invoiceNumber,
        shipping_cost: shippingCost, items,
      })
      notify('Achat reçu au dépôt', `Réception ${response.data.receipt_number} enregistrée et stock central augmenté.`, 'success')
      setInvoiceNumber('')
      setShippingCost('0')
      setLines([{ product: catalog[0] ? String(catalog[0].id) : '', quantity: '', unit_cost: '' }])
      await charger()
    } catch {
      notify('Réception refusée', 'Le serveur n’a pas accepté cette réception. Vérifie les produits, quantités et autorisations.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="central-warehouse-page">
      <TitrePage
        eyebrow="Approvisionnement de l’entreprise"
        title="Dépôt central"
        description="Un stock central unique, indépendant des magasins, avec suivi des réceptions et des sorties."
        actions={(
          <>
            {peutCreerTransfert && <Link className="button button--primary" to="/central-transfers/new"><ArrowLeftRight aria-hidden="true" />Nouveau transfert</Link>}
            <Bouton variant="secondary" icon={<RefreshCw />} disabled={loading} onClick={() => void charger()}>{loading ? 'Actualisation…' : 'Actualiser'}</Bouton>
          </>
        )}
      />

      {loadError && <p className="central-error" role="alert">{loadError}</p>}
      {summary && (
        <section className="central-kpis" aria-label="Indicateurs du dépôt">
          <article><span><Warehouse aria-hidden="true" />Dépôt unique</span><strong>{summary.name}</strong><small>{summary.product_count} référence(s) en stock</small></article>
          <article><span><Package aria-hidden="true" />Quantité disponible</span><strong>{formaterQuantite(Number(summary.quantity))}</strong><small>Quantités sorties du dépôt exclues</small></article>
          <article><span><Warehouse aria-hidden="true" />En transit</span><strong>{formaterQuantite(Number(summary.in_transit_quantity))}</strong><small>Déjà déduit du dépôt, pas encore reçu en magasin</small></article>
          {summary.stock_value !== undefined && <article><span><Boxes aria-hidden="true" />Valeur au coût moyen</span><strong>{formaterArgent(Number(summary.stock_value))}</strong><small>Stock restant au dépôt</small></article>}
        </section>
      )}

      {peutRecevoirAchat && (
        <section className="central-panel">
          <div className="central-panel-heading"><div><h2>Réception fournisseur</h2><p>Une réception augmente le stock du dépôt et crée les mouvements associés.</p></div></div>
          <form className="central-receipt-form" onSubmit={(event) => void recevoirAchat(event)}>
            <label><span>Fournisseur</span><select required value={supplierId} onChange={(event) => setSupplierId(event.target.value)}><option value="">Choisir un fournisseur</option>{suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select></label>
            <label><span>Facture fournisseur</span><input value={invoiceNumber} onChange={(event) => setInvoiceNumber(event.target.value)} /></label>
            <label><span>Frais de transport (Ar)</span><input type="number" min="0" step="0.01" value={shippingCost} onChange={(event) => setShippingCost(event.target.value)} /></label>
            {lines.map((line, index) => (
              <div className="central-receipt-line" key={index}>
                <label><span>Produit</span><select required value={line.product} onChange={(event) => changerLigne(index, 'product', event.target.value)}><option value="">Choisir un produit</option>{catalog.map((product) => <option key={product.id} value={product.id}>{product.code} · {product.name}</option>)}</select></label>
                <label><span>Quantité</span><input required type="number" min="0.001" step="0.001" value={line.quantity} onChange={(event) => changerLigne(index, 'quantity', event.target.value)} /></label>
                <label><span>Coût unitaire (Ar)</span><input required type="number" min="0" step="0.01" value={line.unit_cost} onChange={(event) => changerLigne(index, 'unit_cost', event.target.value)} /></label>
                {lines.length > 1 && <button type="button" className="central-line-remove" onClick={() => setLines((current) => current.filter((_, lineIndex) => lineIndex !== index))}>Retirer</button>}
              </div>
            ))}
            <div className="central-form-actions">
              <Bouton type="button" variant="secondary" onClick={() => setLines((current) => [...current, { product: '', quantity: '', unit_cost: '' }])}>Ajouter un produit</Bouton>
              <Bouton type="submit" disabled={saving || !catalog.length || !suppliers.length}>{saving ? 'Enregistrement…' : 'Valider la réception'}</Bouton>
            </div>
          </form>
        </section>
      )}

      {peutVoirStock && <section className="central-panel">
        <div className="central-panel-heading"><div><h2>Stock disponible</h2><p>Quantités et valorisation indépendantes des magasins.</p></div></div>
        {loading && stock.length === 0 ? <p className="central-empty">Chargement du stock…</p> : stock.length === 0 ? <p className="central-empty">Aucun produit n’a encore été reçu au dépôt central.</p> : (
          <div className="central-table-wrap"><table><thead><tr><th>Code</th><th>Produit</th><th>Quantité centrale</th><th>Coût moyen</th><th>Valeur</th><th>Action</th></tr></thead>
            <tbody>{stock.map((row) => <tr key={row.id}><td>{row.product_code}</td><th scope="row">{row.product_name}</th><td>{formaterQuantite(Number(row.on_hand_quantity))} {row.unit}</td><td>{row.average_cost === undefined ? '—' : formaterArgent(Number(row.average_cost))}</td><td>{row.average_cost === undefined ? '—' : formaterArgent(Number(row.average_cost) * Number(row.on_hand_quantity))}</td><td><Bouton size="small" variant="secondary" onClick={() => navigate(`/details/central-stock/${row.id}`, {
              state: {
                record: row,
                title: row.product_name,
                description: 'Détail du stock central.',
                fields: [
                  { key: 'product_code', label: 'Code' }, { key: 'unit', label: 'Unité' }, { key: 'on_hand_quantity', label: 'Quantité centrale' },
                  { key: 'average_cost', label: 'Coût moyen' }, { key: 'retail_price', label: 'Prix de détail' }, { key: 'updated_at', label: 'Dernière mise à jour' },
                ],
                backTo: '/central-warehouse',
              },
            })}>Voir</Bouton></td></tr>)}</tbody>
          </table></div>
        )}
        {peutVoirCouts && stock.length > 0 && <p className="central-table-footnote">Valeur totale au coût moyen : <strong>{formaterArgent(stockValue)}</strong></p>}
      </section>}

      {peutVoirMouvements && <section className="central-panel">
        <div className="central-panel-heading"><div><h2>Mouvements du dépôt</h2><p>Historique des entrées fournisseur, des ajustements et des transferts sortants.</p></div></div>
        {movements.length === 0 ? <p className="central-empty">Aucun mouvement enregistré.</p> : (
          <div className="central-table-wrap"><table><thead><tr><th>Date</th><th>Référence</th><th>Produit</th><th>Type</th><th>Quantité</th><th>Responsable</th><th>Motif</th><th>Action</th></tr></thead>
            <tbody>{movements.map((movement) => <tr key={movement.id}>
              <td>{dateLabel(movement.occurred_at)}</td><td>{movement.receipt_number ?? movement.transfer_number ?? `MVT-${movement.id}`}</td>
              <th scope="row">{movement.product_code} · {movement.product_name}</th><td>{movementLabels[movement.movement_type]}</td>
              <td className={Number(movement.quantity_delta) < 0 ? 'central-quantity-out' : 'central-quantity-in'}>{Number(movement.quantity_delta) > 0 ? '+' : ''}{formaterQuantite(Number(movement.quantity_delta))} {movement.unit}</td>
              <td>{movement.actor_name}</td><td>{movement.reason}</td><td><Bouton size="small" variant="secondary" onClick={() => navigate(`/details/central-movement/${movement.id}`, {
                state: {
                  record: movement,
                  title: `Mouvement ${movement.receipt_number ?? movement.transfer_number ?? `MVT-${movement.id}`}`,
                  description: 'Détail du mouvement du dépôt central.',
                  fields: [
                    { key: 'occurred_at', label: 'Date' }, { key: 'product_name', label: 'Produit' }, { key: 'product_code', label: 'Code' },
                    { key: 'movement_type', label: 'Type' }, { key: 'quantity_delta', label: 'Quantité' }, { key: 'unit_cost', label: 'Coût unitaire' },
                    { key: 'actor_name', label: 'Responsable' }, { key: 'reason', label: 'Motif' },
                  ],
                  backTo: '/central-warehouse',
                },
              })}>Voir</Bouton></td>
            </tr>)}</tbody>
          </table></div>
        )}
      </section>}
    </div>
  )
}
