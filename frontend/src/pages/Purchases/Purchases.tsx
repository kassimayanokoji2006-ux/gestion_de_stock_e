import { useMemo, useState, type FormEvent } from 'react'
import { Plus, Truck } from 'lucide-react'
import Button from '../../components/common/Button'
import DataTable from '../../components/common/DataTable'
import Modal from '../../components/common/Modal'
import PageHeading from '../../components/common/PageHeading'
import { useApp } from '../../contexts/useApp'
import { ALL_STORES } from '../../data/demoData'
import type { DemoRecord } from '../../types'
import { formatMoney } from '../../utils/format'
import './Purchases.css'

const columns = [
  { key: 'id', label: 'N° achat' },
  { key: 'supplier', label: 'Fournisseur' },
  { key: 'invoiceNumber', label: 'Facture fournisseur' },
  { key: 'date', label: 'Date' },
  { key: 'store', label: 'Magasin' },
  { key: 'amount', label: 'Montant' },
  { key: 'status', label: 'Statut' },
]

export default function Purchases() {
  const { resources, addRecord, updateRecord, activeStore, notify } = useApp()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [supplier, setSupplier] = useState(String(resources.suppliers[0]?.name ?? ''))
  const [productId, setProductId] = useState(String(resources.products[0]?.id ?? ''))
  const [selectedStore, setSelectedStore] = useState(() => activeStore === ALL_STORES
    ? String(resources.stores.find((item) => item.status === 'Actif')?.name ?? '')
    : activeStore)
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [quantity, setQuantity] = useState('')
  const [unitCost, setUnitCost] = useState('')
  const [shippingCost, setShippingCost] = useState('0')
  const [paidNow, setPaidNow] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('Espèces')
  const [paymentReference, setPaymentReference] = useState('')

  const availableStores = resources.stores.filter((item) => (
    item.status === 'Actif' && (activeStore === ALL_STORES || item.name === activeStore)
  ))
  const store = activeStore === ALL_STORES
    ? availableStores.some((item) => item.name === selectedStore)
      ? selectedStore
      : String(availableStores[0]?.name ?? '')
    : activeStore
  const storeProducts = resources.products.filter((item) => item.store === store)
  const selectedProductId = storeProducts.some((item) => item.id === productId)
    ? productId
    : String(storeProducts[0]?.id ?? '')
  const product = storeProducts.find((item) => item.id === selectedProductId)
  const total = quantity && unitCost ? (Number(quantity) * Number(unitCost)) + Number(shippingCost || 0) : 0
  const amountDue = Math.max(0, total - Number(paidNow || 0))
  const filteredPurchases = useMemo(() => resources.purchases.filter((item) => activeStore === 'Tous les magasins' || item.store === activeStore), [resources.purchases, activeStore])

  function receivePurchase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const invoice = invoiceNumber.trim()
    if (!store || !supplier || !product || !invoice || !Number.isInteger(Number(quantity)) || Number(quantity) <= 0 || !Number.isInteger(Number(unitCost)) || Number(unitCost) <= 0) {
      notify('Vérifiez les champs', 'Le produit, le fournisseur, le numéro de facture, la quantité et le prix unitaire sont obligatoires.', 'error')
      return
    }
    if (Number(paidNow) > total) {
      notify('Montant de règlement invalide', 'Le montant payé ne peut pas dépasser le total de la réception.', 'error')
      return
    }
    const needsReference = ['MVola', 'Orange Money', 'Airtel Money', 'Virement', 'Chèque'].includes(paymentMethod)
    if (Number(paidNow) > 0 && needsReference && !paymentReference.trim()) {
      notify('Référence requise', 'Saisissez la référence du règlement mobile ou bancaire.', 'error')
      return
    }
    if (paymentReference.trim() && resources.payments.some((item) => item.reference === paymentReference.trim())) {
      notify('Référence déjà utilisée', 'Cette référence figure déjà dans les paiements de démonstration.', 'error')
      return
    }
    const duplicate = resources.purchases.some((item) =>
      item.supplier === supplier && String(item.invoiceNumber ?? '').toLocaleLowerCase('fr') === invoice.toLocaleLowerCase('fr'))
    if (duplicate) {
      notify('Facture déjà enregistrée', `La facture ${invoice} existe déjà pour ${supplier}.`, 'error')
      return
    }

    const received = Number(quantity)
    const oldQuantity = Number(product.stock)
    const oldCost = Number(product.purchaseCost ?? unitCost)
    const landedUnitCost = Math.round(Number(unitCost) + Number(shippingCost || 0) / received)
    const weightedCost = oldQuantity > 0
      ? Math.round((oldQuantity * oldCost + received * landedUnitCost) / (oldQuantity + received))
      : landedUnitCost
    const purchaseId = `ACH-DEMO-${String(resources.purchases.length + 1).padStart(3, '0')}`
    const date = new Intl.DateTimeFormat('fr-FR').format(new Date())
    const purchase: DemoRecord = {
      id: purchaseId,
      supplier,
      invoiceNumber: invoice,
      date,
      store,
      amount: total,
      status: 'Reçu',
      paid: Number(paidNow || 0),
      product: String(product.name),
      quantity: received,
    }

    updateRecord('products', {
      ...product,
      stock: oldQuantity + received,
      purchaseCost: weightedCost,
      status: oldQuantity + received > 0 ? 'Actif' : 'Rupture',
    })
    addRecord('stock', {
      id: `MVT-DEMO-${String(resources.stock.length + 1).padStart(3, '0')}`,
      product: String(product.name),
      type: 'Réception',
      quantity: received,
      store,
      date,
      status: 'Validé',
    })
    addRecord('purchases', purchase)

    if (amountDue > 0) {
      const supplierRecord = resources.suppliers.find((item) => item.name === supplier && item.store === store)
      if (supplierRecord) {
        updateRecord('suppliers', {
          ...supplierRecord,
          balance: Number(supplierRecord.balance) + amountDue,
          status: 'À payer',
        })
      }
    }
    if (Number(paidNow) > 0) {
      addRecord('payments', {
        id: `PAY-DEMO-${String(resources.payments.length + 1).padStart(3, '0')}`,
        party: supplier,
        method: paymentMethod,
        reference: paymentReference.trim() || '—',
        amount: Number(paidNow),
        date,
        status: 'Confirmé',
      })
    }

    setDialogOpen(false)
    setInvoiceNumber('')
    setQuantity('')
    setUnitCost('')
    setShippingCost('0')
    setPaidNow('')
    setPaymentMethod('Espèces')
    setPaymentReference('')
    notify('Réception simulée', `${received} ${String(product.unit)} reçu(s). Coût moyen indicatif : ${formatMoney(weightedCost)}. Aucune API n’a été appelée.`, 'success')
  }

  return (
    <div className="purchases-page">
      <PageHeading eyebrow="Approvisionnement" title="Achats & réceptions" description="Saisissez les factures fournisseurs et réceptionnez les marchandises dans le stock." actions={<Button icon={<Plus />} onClick={() => setDialogOpen(true)}>Réceptionner un achat</Button>} />
      <div className="purchases-demo-banner"><span className="demo-dot" /> La réception, les coûts moyens et les soldes sont simulés dans cette session uniquement.</div>
      <div className="purchase-summary">
        <article><span><Truck /></span><div><strong>{filteredPurchases.length}</strong><small>Achats dans la liste</small></div></article>
        <article><span><Plus /></span><div><strong>{formatMoney(filteredPurchases.reduce((sum, item) => sum + Number(item.amount), 0))}</strong><small>Montants d’exemple</small></div></article>
        <article><span className="demo-dot" /><div><strong>Stock à la réception</strong><small>Le stock ne bouge qu’à la validation de la réception.</small></div></article>
      </div>
      <DataTable columns={columns} rows={filteredPurchases} />
      {dialogOpen && <Modal title="Réceptionner une facture fournisseur" description="L’enregistrement met à jour le stock et le coût pondéré de démonstration." onClose={() => setDialogOpen(false)} wide>
        <form className="form-grid" onSubmit={receivePurchase}>
          <label className="form-field"><span>Fournisseur *</span><select required value={supplier} onChange={(event) => setSupplier(event.target.value)}>{resources.suppliers.map((item) => <option key={item.id}>{String(item.name)}</option>)}</select></label>
          <label className="form-field"><span>Facture fournisseur *</span><input required value={invoiceNumber} onChange={(event) => setInvoiceNumber(event.target.value)} /></label>
          <label className="form-field"><span>Produit réceptionné *</span><select required value={selectedProductId} onChange={(event) => setProductId(event.target.value)}>{storeProducts.map((item) => <option key={item.id} value={item.id}>{String(item.name)} · {item.stock} {String(item.unit)}</option>)}</select></label>
          <label className="form-field"><span>Magasin de réception *</span>{activeStore === ALL_STORES
            ? <select required value={store} onChange={(event) => {
              const nextStore = event.target.value
              setSelectedStore(nextStore)
              setProductId(String(resources.products.find((item) => item.store === nextStore)?.id ?? ''))
            }}>{availableStores.map((item) => <option key={item.id} value={String(item.name)}>{String(item.name)}</option>)}</select>
            : <input value={store} readOnly />}</label>
          <label className="form-field"><span>Quantité reçue *</span><input type="number" min="1" step="1" required value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label>
          <label className="form-field"><span>Coût d’achat unitaire (Ar) *</span><input type="number" min="1" step="1" required value={unitCost} onChange={(event) => setUnitCost(event.target.value)} /></label>
          <label className="form-field"><span>Transport (Ar)</span><input type="number" min="0" value={shippingCost} onChange={(event) => setShippingCost(event.target.value)} /></label>
          <label className="form-field"><span>Règlement immédiat (Ar)</span><input type="number" min="0" value={paidNow} onChange={(event) => setPaidNow(event.target.value)} /></label>
          {Number(paidNow) > 0 && <label className="form-field"><span>Mode de règlement *</span><select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}><option>Espèces</option><option>MVola</option><option>Orange Money</option><option>Airtel Money</option><option>Virement</option><option>Chèque</option></select></label>}
          {Number(paidNow) > 0 && ['MVola', 'Orange Money', 'Airtel Money', 'Virement', 'Chèque'].includes(paymentMethod) && <label className="form-field"><span>Référence transaction *</span><input required value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} /></label>}
          <div className="purchase-calculation form-field--full">
            <div><span>Total de la réception</span><strong>{formatMoney(total)}</strong></div>
            <div><span>Solde fournisseur</span><strong>{formatMoney(amountDue)}</strong></div>
            <small>{product ? `Stock actuel : ${product.stock} ${String(product.unit)} · Coût moyen estimé après réception : ${formatMoney((Number(product.stock) * Number(product.purchaseCost ?? unitCost) + Number(quantity) * (Number(unitCost) + Number(shippingCost || 0) / Math.max(1, Number(quantity)))) / Math.max(1, Number(product.stock) + Number(quantity)))}` : 'Sélectionnez un produit pour estimer le coût moyen.'}</small>
          </div>
          <div className="form-actions"><Button type="button" variant="secondary" onClick={() => setDialogOpen(false)}>Annuler</Button><Button type="submit">Valider la réception en démo</Button></div>
        </form>
      </Modal>}
    </div>
  )
}
