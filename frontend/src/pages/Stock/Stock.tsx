import { useMemo, useState, type FormEvent } from 'react'
import { ArrowDownLeft, ArrowLeftRight, Boxes, ClipboardCheck, Package, Plus } from 'lucide-react'
import Button from '../../components/common/Button'
import DataTable from '../../components/common/DataTable'
import Modal from '../../components/common/Modal'
import PageHeading from '../../components/common/PageHeading'
import StatCard from '../../components/common/StatCard'
import { useApp } from '../../contexts/useApp'
import type { DemoRecord } from '../../types'
import './Stock.css'

type DialogMode = 'movement' | 'inventory' | 'transfer'

const columns = [
  { key: 'id', label: 'Référence' },
  { key: 'product', label: 'Produit' },
  { key: 'type', label: 'Mouvement' },
  { key: 'quantity', label: 'Quantité' },
  { key: 'store', label: 'Magasin' },
  { key: 'date', label: 'Date' },
  { key: 'status', label: 'Statut' },
]

export default function Stock() {
  const { resources, activeStore, addRecord, updateRecord, notify } = useApp()
  const [dialog, setDialog] = useState<DialogMode | null>(null)
  const [productId, setProductId] = useState(String(resources.products[0]?.id ?? ''))
  const [movementType, setMovementType] = useState('Entrée')
  const [quantity, setQuantity] = useState('')
  const [reason, setReason] = useState('')
  const [destination, setDestination] = useState('Dépôt Ivato')
  const [countedQuantity, setCountedQuantity] = useState('')
  const [search, setSearch] = useState('')
  const product = resources.products.find((item) => item.id === productId)
  const countDifference = Number(countedQuantity) - Number(product?.stock ?? 0)

  const visibleMovements = useMemo(() => resources.stock.filter((item) => {
    const matchesStore = activeStore === 'Tous les magasins' || item.store === activeStore || item.destination === activeStore
    const matchesSearch = Object.values(item).some((value) => String(value).toLocaleLowerCase('fr').includes(search.toLocaleLowerCase('fr')))
    return matchesStore && matchesSearch
  }), [resources.stock, activeStore, search])

  const pendingTransfers = resources.stock.filter((item) => item.type === 'Transfert' && item.status === 'En transit')
  const lowStock = resources.products.filter((item) => item.status === 'Stock bas' || item.status === 'Rupture').length

  function recordMovement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!product || !reason.trim() || !Number.isInteger(Number(quantity)) || Number(quantity) <= 0) {
      notify('Données de mouvement invalides', 'Choisissez un produit, une quantité entière positive et indiquez un motif.', 'error')
      return
    }
    const isOutflow = ['Sortie', 'Casse', 'Péremption'].includes(movementType)
    const delta = isOutflow ? -Number(quantity) : Number(quantity)
    const nextStock = Number(product.stock) + delta
    if (nextStock < 0) {
      notify('Stock insuffisant', `Le mouvement ferait passer le stock sous zéro (${product.stock} disponible(s)).`, 'error')
      return
    }
    if (movementType === 'Ajustement' && !window.confirm(`Confirmer l’ajustement de ${product.name} ? Écart : ${delta > 0 ? '+' : ''}${delta}.`)) return

    updateRecord('products', { ...product, stock: nextStock, status: nextStock === 0 ? 'Rupture' : nextStock <= 12 ? 'Stock bas' : 'Actif' })
    addRecord('stock', {
      id: `MVT-DEMO-${String(resources.stock.length + 1).padStart(3, '0')}`,
      product: String(product.name),
      type: movementType,
      quantity: delta,
      store: activeStore === 'Tous les magasins' ? 'Magasin Analakely' : activeStore,
      reason: reason.trim(),
      date: new Intl.DateTimeFormat('fr-FR').format(new Date()),
      status: 'Validé',
    })
    setDialog(null)
    setQuantity('')
    setReason('')
    notify('Mouvement enregistré en démo', 'La quantité modifiée reste locale et ne représente pas un stock serveur.', 'success')
  }

  function recordInventory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!product || !reason.trim() || !Number.isInteger(Number(countedQuantity)) || Number(countedQuantity) < 0) {
      notify('Comptage invalide', 'Saisissez un comptage entier positif ou nul et un motif.', 'error')
      return
    }
    if (countDifference !== 0 && !window.confirm(`Valider l’écart d’inventaire de ${countDifference > 0 ? '+' : ''}${countDifference} ${String(product.unit)} ?`)) return
    if (countDifference !== 0) {
      updateRecord('products', { ...product, stock: Number(countedQuantity), status: Number(countedQuantity) === 0 ? 'Rupture' : Number(countedQuantity) <= 12 ? 'Stock bas' : 'Actif' })
      addRecord('stock', {
        id: `INV-DEMO-${String(resources.stock.length + 1).padStart(3, '0')}`,
        product: String(product.name),
        type: 'Inventaire',
        quantity: countDifference,
        store: activeStore === 'Tous les magasins' ? 'Magasin Analakely' : activeStore,
        reason: reason.trim(),
        date: new Intl.DateTimeFormat('fr-FR').format(new Date()),
        status: 'Validé',
      })
    }
    setDialog(null)
    setReason('')
    setCountedQuantity('')
    notify('Comptage terminé', countDifference === 0 ? 'Aucun écart constaté.' : `Écart de ${countDifference > 0 ? '+' : ''}${countDifference} enregistré en démonstration.`, 'success')
  }

  function shipTransfer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!product || !Number.isInteger(Number(quantity)) || Number(quantity) <= 0 || !reason.trim()) {
      notify('Transfert invalide', 'Choisissez un produit, une quantité entière et un motif.', 'error')
      return
    }
    if (Number(quantity) > Number(product.stock)) {
      notify('Stock insuffisant', `Quantité globale de démonstration : ${product.stock}.`, 'error')
      return
    }
    if (destination === activeStore) {
      notify('Magasin destinataire invalide', 'Choisissez une destination différente du magasin de départ.', 'error')
      return
    }
    addRecord('stock', {
      id: `TRF-DEMO-${String(resources.stock.length + 1).padStart(3, '0')}`,
      product: String(product.name),
      type: 'Transfert',
      quantity: Number(quantity),
      store: activeStore === 'Tous les magasins' ? 'Magasin Analakely' : activeStore,
      destination,
      reason: reason.trim(),
      date: new Intl.DateTimeFormat('fr-FR').format(new Date()),
      status: 'En transit',
    })
    setDialog(null)
    setQuantity('')
    setReason('')
    notify('Transfert expédié en démo', 'Le mouvement est en transit. La réception doit être confirmée à destination.', 'success')
  }

  function confirmTransfer(transfer: DemoRecord) {
    updateRecord('stock', { ...transfer, status: 'Réceptionné' })
    addRecord('stock', {
      id: `${transfer.id}-RECU`,
      product: String(transfer.product),
      type: 'Réception transfert',
      quantity: Number(transfer.quantity),
      store: String(transfer.destination ?? ''),
      source: String(transfer.store),
      date: new Intl.DateTimeFormat('fr-FR').format(new Date()),
      status: 'Validé',
    })
    notify('Réception simulée confirmée', 'Le transfert passe en statut reçu. Le stock global reste indicatif faute de données par magasin.', 'success')
  }

  function showDialog(mode: DialogMode) {
    setDialog(mode)
    setProductId(String(resources.products[0]?.id ?? ''))
    setQuantity('')
    setReason('')
  }

  return (
    <div className="stock-page">
      <PageHeading eyebrow="Inventaires & mouvements" title="Gestion des stocks" description="Contrôlez les quantités, les écarts et les transferts de marchandises." actions={<Button icon={<Plus />} onClick={() => showDialog('movement')}>Nouveau mouvement</Button>} />
      <div className="stock-demo-banner"><span className="demo-dot" /> Quantités globales de démonstration. Le stock réel par magasin n’est pas disponible via l’API.</div>
      <section className="stats-grid stock-stats">
        <StatCard label="Références suivies" value={String(resources.products.length)} detail="Catalogue de démonstration" icon={Package} tone="blue" />
        <StatCard label="Stock bas ou en rupture" value={String(lowStock)} detail="À réapprovisionner" icon={ArrowDownLeft} tone="amber" />
        <StatCard label="Mouvements affichés" value={String(visibleMovements.length)} detail="Historique local" icon={Boxes} tone="sky" />
        <StatCard label="Transferts en transit" value={String(pendingTransfers.length)} detail="Réception à confirmer" icon={ArrowLeftRight} tone="green" />
      </section>
      <div className="stock-actions">
        <Button variant="secondary" icon={<ClipboardCheck />} onClick={() => showDialog('inventory')}>Lancer un inventaire</Button>
        <Button variant="secondary" icon={<ArrowLeftRight />} onClick={() => showDialog('transfer')}>Transférer du stock</Button>
      </div>
      {pendingTransfers.length > 0 && (
        <section className="transfer-inbox">
          <div><strong>Transferts en attente de réception</strong><span>Confirmez l’arrivée physique des marchandises.</span></div>
          {pendingTransfers.map((transfer) => <div className="transfer-inbox-row" key={transfer.id}>
            <span><b>{String(transfer.product)}</b><small>{String(transfer.quantity)} article(s) · {String(transfer.store)} → {String(transfer.destination)}</small></span>
            <Button size="small" onClick={() => confirmTransfer(transfer)}>Confirmer réception</Button>
          </div>)}
        </section>
      )}
      <div className="stock-filter"><label className="search-field"><span className="sr-only">Rechercher un mouvement</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Rechercher un produit, un type ou un magasin…" /></label><span>{visibleMovements.length} mouvement(s)</span></div>
      <DataTable columns={columns} rows={visibleMovements} />
      {dialog === 'movement' && <Modal title="Enregistrer un mouvement" description="Chaque entrée ou sortie locale exige un motif et ne peut pas créer de stock négatif." onClose={() => setDialog(null)}>
        <form className="form-grid" onSubmit={recordMovement}>
          <label className="form-field form-field--full"><span>Produit *</span><select value={productId} onChange={(event) => setProductId(event.target.value)}>{resources.products.map((item) => <option value={item.id} key={item.id}>{String(item.name)} · {item.stock} {String(item.unit)}</option>)}</select></label>
          <label className="form-field"><span>Type *</span><select value={movementType} onChange={(event) => setMovementType(event.target.value)}><option>Entrée</option><option>Sortie</option><option>Casse</option><option>Péremption</option><option>Ajustement</option></select></label>
          <label className="form-field"><span>Quantité *</span><input type="number" step="1" min="1" required value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label>
          <label className="form-field form-field--full"><span>Motif *</span><input required value={reason} onChange={(event) => setReason(event.target.value)} /></label>
          <div className="form-actions"><Button type="button" variant="secondary" onClick={() => setDialog(null)}>Annuler</Button><Button type="submit">Enregistrer en démo</Button></div>
        </form>
      </Modal>}
      {dialog === 'inventory' && <Modal title="Compter le stock" description="L’écart n’est appliqué qu’après confirmation. Exemple local, sans validation serveur." onClose={() => setDialog(null)}>
        <form className="form-grid" onSubmit={recordInventory}>
          <label className="form-field form-field--full"><span>Produit *</span><select value={productId} onChange={(event) => setProductId(event.target.value)}>{resources.products.map((item) => <option value={item.id} key={item.id}>{String(item.name)} · système : {item.stock} {String(item.unit)}</option>)}</select></label>
          <label className="form-field form-field--full"><span>Quantité comptée *</span><input type="number" min="0" step="1" required value={countedQuantity} onChange={(event) => setCountedQuantity(event.target.value)} /></label>
          <label className="form-field form-field--full"><span>Motif / référence d’inventaire *</span><input required value={reason} onChange={(event) => setReason(event.target.value)} /></label>
          <div className={`inventory-difference ${countDifference === 0 ? '' : 'inventory-difference--changed'}`}>Écart calculé : {countDifference > 0 ? '+' : ''}{countDifference || 0} {String(product?.unit ?? 'unité')}{countDifference !== 0 && ' · la confirmation est requise'}</div>
          <div className="form-actions"><Button type="button" variant="secondary" onClick={() => setDialog(null)}>Annuler</Button><Button type="submit">Valider le comptage</Button></div>
        </form>
      </Modal>}
      {dialog === 'transfer' && <Modal title="Transfert entre magasins" description="Le transfert reste en transit jusqu’à confirmation de réception à destination." onClose={() => setDialog(null)}>
        <form className="form-grid" onSubmit={shipTransfer}>
          <label className="form-field form-field--full"><span>Produit *</span><select value={productId} onChange={(event) => setProductId(event.target.value)}>{resources.products.map((item) => <option value={item.id} key={item.id}>{String(item.name)} · {item.stock} {String(item.unit)} disponibles (global)</option>)}</select></label>
          <label className="form-field"><span>Magasin de départ</span><input value={activeStore === 'Tous les magasins' ? 'Magasin Analakely' : activeStore} readOnly /></label>
          <label className="form-field"><span>Destination *</span><select value={destination} onChange={(event) => setDestination(event.target.value)}><option>Magasin Analakely</option><option>Dépôt Ivato</option><option>Magasin Toamasina</option></select></label>
          <label className="form-field"><span>Quantité expédiée *</span><input type="number" min="1" step="1" required value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label>
          <label className="form-field"><span>Motif *</span><input required value={reason} onChange={(event) => setReason(event.target.value)} /></label>
          <div className="stock-api-note form-field--full">Les stocks par magasin et la réservation de stock ne sont pas fournis par l’API actuelle. Ce transfert est une illustration et ne réserve pas de marchandise réelle.</div>
          <div className="form-actions"><Button type="button" variant="secondary" onClick={() => setDialog(null)}>Annuler</Button><Button type="submit">Expédier en démo</Button></div>
        </form>
      </Modal>}
    </div>
  )
}
