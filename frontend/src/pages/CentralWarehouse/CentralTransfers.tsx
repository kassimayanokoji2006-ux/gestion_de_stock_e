import { ArrowLeft, ArrowLeftRight, CheckCircle2, Clock3, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import Bouton from '../../composants/commun/Bouton'
import TitrePage from '../../composants/commun/TitrePage'
import { useApp } from '../../contextes/utiliserApplication'
import { apiClient } from '../../services/api'
import { formaterQuantite } from '../../utilitaires/formatage'
import { erreurValidationTransfertCentral } from './transferRules'
import './CentralWarehouse.css'
import './CentralTransfers.css'

type CentralStockOption = { product: number; product_code: string; product_name: string; unit: string; on_hand_quantity: string }
type TransferItem = { id: number; product: number; product_code: string; product_name: string; unit: string; quantity_sent: string; quantity_received: string | null }
type CentralTransfer = {
  id: number
  transfer_number: string
  status: 'in_transit' | 'received'
  destination_store: number
  destination_store_name: string
  reason: string
  shipped_at: string
  received_at: string | null
  created_by_name: string
  received_by_name: string | null
  items: TransferItem[]
}
type TransferLineDraft = { product: string; quantity: string }

const statutLabel: Record<CentralTransfer['status'], string> = { in_transit: 'En transit', received: 'Réceptionné' }

function dateTexte(value: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Date inconnue' : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(date)
}

export default function CentralTransfers() {
  const location = useLocation()
  const navigate = useNavigate()
  const { transferId } = useParams()
  const { resources, isOwner, hasPermission, notify, refreshData } = useApp()
  const isNew = location.pathname.endsWith('/new')
  const isDetail = Boolean(transferId)
  const canCreate = isOwner || hasPermission('Créer un transfert du dépôt')
  const canValidate = isOwner || hasPermission('Valider les transferts du dépôt')
  const canReceive = isOwner || hasPermission('Réceptionner un transfert du dépôt')
  const [stock, setStock] = useState<CentralStockOption[]>([])
  const [transfers, setTransfers] = useState<CentralTransfer[]>([])
  const [transfer, setTransfer] = useState<CentralTransfer | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [storeId, setStoreId] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [productFilter, setProductFilter] = useState('')
  const [reason, setReason] = useState('Approvisionnement du magasin')
  const [lines, setLines] = useState<TransferLineDraft[]>([{ product: '', quantity: '' }])

  const stockByProduct = useMemo(() => new Map(stock.map((row) => [String(row.product), row])), [stock])
  const availableStores = resources.stores.filter((store) => store.status === 'Actif')

  const loadStock = useCallback(async () => {
    const response = await apiClient.get<CentralStockOption[]>('/central-warehouse/stock/')
    setStock(response.data.filter((row) => Number(row.on_hand_quantity) > 0))
    setLines((current) => current.map((line, index) => index === 0 && !line.product && response.data[0]
      ? { ...line, product: String(response.data[0].product) }
      : line))
  }, [])

  const loadHistory = useCallback(async () => {
    const response = await apiClient.get<CentralTransfer[]>('/central-transfers/', {
      params: {
        ...(storeId ? { store: storeId } : {}),
        ...(fromDate ? { from: fromDate } : {}),
        ...(toDate ? { to: toDate } : {}),
        ...(productFilter ? { product: productFilter } : {}),
      },
    })
    setTransfers(response.data)
  }, [fromDate, productFilter, storeId, toDate])

  const loadDetail = useCallback(async () => {
    if (!transferId) return
    const response = await apiClient.get<CentralTransfer>(`/central-transfers/${transferId}/`)
    setTransfer(response.data)
  }, [transferId])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      if (isNew) await loadStock()
      else if (isDetail) await loadDetail()
      else await Promise.all([loadHistory(), loadStock()])
    } catch {
      setError('Impossible de charger les transferts. Vérifie les autorisations et réessaie.')
    } finally {
      setLoading(false)
    }
  }, [isDetail, isNew, loadDetail, loadHistory, loadStock])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => active && load())
    return () => { active = false }
  }, [load])

  function updateLine(index: number, field: keyof TransferLineDraft, value: string) {
    setLines((current) => current.map((line, lineIndex) => lineIndex === index ? { ...line, [field]: value } : line))
  }

  async function submitTransfer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const items = lines.map((line) => ({ product: Number(line.product), quantity: line.quantity }))
    const validationError = erreurValidationTransfertCentral(
      storeId,
      reason,
      items,
      new Map(stock.map((row) => [String(row.product), Number(row.on_hand_quantity)])),
      canValidate,
    )
    if (validationError) {
      notify('Transfert à vérifier', validationError, 'error')
      return
    }
    setSaving(true)
    try {
      const response = await apiClient.post<CentralTransfer>('/central-transfers/dispatch/', {
        destination_store: Number(storeId), reason: reason.trim(), items,
      })
      await refreshData()
      notify('Transfert expédié', `${response.data.transfer_number} est en transit. Le magasin doit confirmer la réception.`, 'success')
      navigate(`/central-transfers/${response.data.id}`)
    } catch {
      notify('Transfert refusé', 'Le dépôt ne dispose peut-être pas des quantités demandées ou tu ne peux pas approvisionner ce magasin.', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function receiveTransfer() {
    if (!transfer) return
    setSaving(true)
    try {
      const response = await apiClient.post<CentralTransfer>(`/central-transfers/${transfer.id}/receive/`)
      setTransfer(response.data)
      await refreshData()
      notify('Réception confirmée', `${response.data.transfer_number} a été ajouté au stock du magasin.`, 'success')
    } catch {
      notify('Réception impossible', 'Vérifie que tu es affecté au magasin destinataire et que le transfert est encore en transit.', 'error')
    } finally {
      setSaving(false)
    }
  }

  if (isNew) return (
    <div className="central-transfer-page">
      <TitrePage eyebrow="Dépôt central" title="Nouveau transfert" description="Les quantités quittent le dépôt à l’expédition et entrent dans le stock du magasin à la réception." actions={<Link className="button button--secondary" to="/central-warehouse"><ArrowLeft aria-hidden="true" />Retour au dépôt</Link>} />
      {error && <p className="central-error" role="alert">{error}</p>}
      {!canCreate && <p className="central-error" role="alert">Ton compte ne peut pas créer de transfert depuis le dépôt central.</p>}
      {!canValidate && canCreate && <p className="central-transfer-note">Tu peux préparer un transfert, mais la validation finale nécessite la permission « Valider les transferts du dépôt ».</p>}
      <section className="central-panel">
        {loading ? <p className="central-empty">Chargement des quantités disponibles…</p> : stock.length === 0 ? <p className="central-empty">Aucun stock disponible au dépôt central. Enregistre d’abord une réception fournisseur.</p> : (
          <form className="central-transfer-form" onSubmit={(event) => void submitTransfer(event)}>
            <label><span>Magasin destinataire</span><select required value={storeId} onChange={(event) => setStoreId(event.target.value)}><option value="">Choisir un magasin</option>{availableStores.map((store) => <option key={store.id} value={store.id}>{String(store.name)}</option>)}</select></label>
            <label><span>Motif</span><input required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} /></label>
            <h2>Produits à transférer</h2>
            {lines.map((line, index) => {
              const selected = stockByProduct.get(line.product)
              return <div className="central-transfer-line" key={index}>
                <label><span>Produit</span><select required value={line.product} onChange={(event) => updateLine(index, 'product', event.target.value)}><option value="">Choisir un produit</option>{stock.map((row) => <option key={row.product} value={row.product}>{row.product_code} · {row.product_name}</option>)}</select></label>
                <div className="central-transfer-available"><span>Disponible au dépôt</span><strong>{formaterQuantite(Number(selected?.on_hand_quantity ?? 0))} {selected?.unit ?? ''}</strong></div>
                <label><span>Quantité à envoyer</span><input required type="number" min="0.001" max={selected?.on_hand_quantity} step="0.001" value={line.quantity} onChange={(event) => updateLine(index, 'quantity', event.target.value)} /></label>
                {lines.length > 1 && <button type="button" className="central-line-remove" onClick={() => setLines((current) => current.filter((_, lineIndex) => lineIndex !== index))}>Retirer</button>}
              </div>
            })}
            <div className="central-form-actions"><Bouton type="button" variant="secondary" onClick={() => setLines((current) => [...current, { product: '', quantity: '' }])}>Ajouter un produit</Bouton><Bouton type="submit" disabled={saving || loading || !canValidate}>{saving ? 'Validation…' : 'Vérifier et expédier'}</Bouton></div>
          </form>
        )}
      </section>
    </div>
  )

  if (isDetail) return (
    <div className="central-transfer-page">
      <TitrePage eyebrow="Historique du dépôt" title={transfer?.transfer_number ?? 'Détail du transfert'} description="Détail, quantités et réception du transfert." actions={<Link className="button button--secondary" to="/central-transfers"><ArrowLeft aria-hidden="true" />Retour à l’historique</Link>} />
      {error && <p className="central-error" role="alert">{error}</p>}
      {loading ? <p className="central-empty">Chargement du transfert…</p> : transfer && <>
        <section className="central-transfer-summary">
          <article><span>Statut</span><strong>{statutLabel[transfer.status]}</strong></article>
          <article><span>Magasin destinataire</span><strong>{transfer.destination_store_name}</strong></article>
          <article><span>Expédié le</span><strong>{dateTexte(transfer.shipped_at)}</strong></article>
          <article><span>Responsable</span><strong>{transfer.created_by_name}</strong></article>
          <article><span>Réception</span><strong>{transfer.received_at ? `${dateTexte(transfer.received_at)} · ${transfer.received_by_name ?? ''}` : 'En attente'}</strong></article>
        </section>
        {transfer.status === 'in_transit' && canReceive && <div className="central-transfer-receive"><p>Confirme uniquement lorsque les marchandises sont arrivées physiquement au magasin.</p><Bouton icon={<CheckCircle2 />} disabled={saving} onClick={() => void receiveTransfer()}>{saving ? 'Réception…' : 'Confirmer la réception'}</Bouton></div>}
        <section className="central-panel"><div className="central-panel-heading"><div><h2>Produits transférés</h2><p>{transfer.reason}</p></div></div>
          <div className="central-table-wrap"><table><thead><tr><th>Code</th><th>Produit</th><th>Envoyé</th><th>Reçu</th></tr></thead><tbody>{transfer.items.map((item) => <tr key={item.id}><td>{item.product_code}</td><th scope="row">{item.product_name}</th><td>{formaterQuantite(Number(item.quantity_sent))} {item.unit}</td><td>{item.quantity_received === null ? 'En attente' : `${formaterQuantite(Number(item.quantity_received))} ${item.unit}`}</td></tr>)}</tbody></table></div>
        </section>
      </>}
    </div>
  )

  return (
    <div className="central-transfer-page">
      <TitrePage eyebrow="Dépôt central" title="Historique des transferts" description="Suivi des envois, des magasins destinataires et des réceptions." actions={canCreate && <Link className="button button--primary" to="/central-transfers/new"><ArrowLeftRight aria-hidden="true" />Nouveau transfert</Link>} />
      {error && <p className="central-error" role="alert">{error}</p>}
      <section className="central-transfer-filters">
        <label><span>Du</span><input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} /></label>
        <label><span>Au</span><input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} /></label>
        <label><span>Magasin</span><select value={storeId} onChange={(event) => setStoreId(event.target.value)}><option value="">Tous les magasins accessibles</option>{availableStores.map((store) => <option key={store.id} value={store.id}>{String(store.name)}</option>)}</select></label>
        <label><span>Produit</span><select value={productFilter} onChange={(event) => setProductFilter(event.target.value)}><option value="">Tous les produits</option>{stock.map((row) => <option key={row.product} value={row.product}>{row.product_code} · {row.product_name}</option>)}</select></label>
        <Bouton variant="secondary" icon={<RefreshCw />} disabled={loading} onClick={() => void load()}>{loading ? 'Chargement…' : 'Appliquer les filtres'}</Bouton>
      </section>
      {loading && transfers.length === 0 ? <p className="central-empty">Chargement de l’historique…</p> : transfers.length === 0 ? <p className="central-empty">Aucun transfert ne correspond aux filtres.</p> : (
        <section className="central-panel"><div className="central-table-wrap"><table><thead><tr><th>Numéro</th><th>Date</th><th>Magasin</th><th>Produits</th><th>Quantité</th><th>Responsable</th><th>Statut</th><th /></tr></thead>
          <tbody>{transfers.map((row) => <tr key={row.id}><th scope="row">{row.transfer_number}</th><td>{dateTexte(row.shipped_at)}</td><td>{row.destination_store_name}</td><td>{row.items.map((item) => item.product_name).join(', ')}</td><td>{formaterQuantite(row.items.reduce((sum, item) => sum + Number(item.quantity_sent), 0))}</td><td>{row.created_by_name}</td><td>{statutLabel[row.status]}</td><td><Link to={`/central-transfers/${row.id}`}>Détail</Link></td></tr>)}</tbody>
        </table></div></section>
      )}
      {!canCreate && <p className="central-transfer-note"><Clock3 aria-hidden="true" /> Consultation uniquement : ton compte ne peut pas créer de transfert.</p>}
    </div>
  )
}
