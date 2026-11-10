import { useMemo, useState, type FormEvent } from 'react'
import { Plus, Truck } from 'lucide-react'
import Bouton from '../../composants/commun/Bouton'
import TableauDonnees from '../../composants/commun/TableauDonnees'
import FenetreModale from '../../composants/commun/FenetreModale'
import TitrePage from '../../composants/commun/TitrePage'
import { useApp } from '../../contextes/utiliserApplication'
import { TOUS_MAGASINS } from '../../donnees/donneesDemo'
import type { EnregistrementDemo } from '../../types'
import { formaterArgent } from '../../utilitaires/formatage'
import './Achats.css'

const columns = [
  { key: 'id', label: 'N° achat' },
  { key: 'supplier', label: 'Fournisseur' },
  { key: 'invoiceNumber', label: 'Facture fournisseur' },
  { key: 'date', label: 'Date' },
  { key: 'store', label: 'Magasin' },
  { key: 'amount', label: 'Montant' },
  { key: 'status', label: 'Statut' },
]

export default function Achats() {
  const { resources, addRecord, updateRecord, activeStore, notify } = useApp()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [supplier, setSupplier] = useState(String(resources.suppliers[0]?.name ?? ''))
  const [productId, setProductId] = useState(String(resources.products[0]?.id ?? ''))
  const [selectedStore, setSelectedStore] = useState(() => activeStore === TOUS_MAGASINS
    ? String(resources.stores.find((article) => article.status === 'Actif')?.name ?? '')
    : activeStore)
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [quantity, setQuantity] = useState('')
  const [unitCost, setUnitCost] = useState('')
  const [shippingCost, setShippingCost] = useState('0')
  const [paidNow, setPaidNow] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('Espèces')
  const [paymentReference, setPaymentReference] = useState('')

  const disponibleStores = resources.stores.filter((article) => (
    article.status === 'Actif' && (activeStore === TOUS_MAGASINS || article.name === activeStore)
  ))
  const magasin = activeStore === TOUS_MAGASINS
    ? disponibleStores.some((article) => article.name === selectedStore)
      ? selectedStore
      : String(disponibleStores[0]?.name ?? '')
    : activeStore
  const magasinProducts = resources.products.filter((article) => article.store === magasin)
  const selectionneProduitIdentifiant = magasinProducts.some((article) => article.id === productId)
    ? productId
    : String(magasinProducts[0]?.id ?? '')
  const produit = magasinProducts.find((article) => article.id === selectionneProduitIdentifiant)
  const total = quantity && unitCost ? (Number(quantity) * Number(unitCost)) + Number(shippingCost || 0) : 0
  const montantDu = Math.max(0, total - Number(paidNow || 0))
  const filteredAchats = useMemo(() => resources.purchases.filter((article) => activeStore === 'Tous les magasins' || article.store === activeStore), [resources.purchases, activeStore])

  function recevoirAchat(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault()
    const facture = invoiceNumber.trim()
    if (!magasin || !supplier || !produit || !facture || !Number.isInteger(Number(quantity)) || Number(quantity) <= 0 || !Number.isInteger(Number(unitCost)) || Number(unitCost) <= 0) {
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
    if (paymentReference.trim() && resources.payments.some((article) => article.reference === paymentReference.trim())) {
      notify('Référence déjà utilisée', 'Cette référence figure déjà dans les paiements.', 'error')
      return
    }
    const doublon = resources.purchases.some((article) =>
      article.supplier === supplier && String(article.invoiceNumber ?? '').toLocaleLowerCase('fr') === facture.toLocaleLowerCase('fr'))
    if (doublon) {
      notify('Facture déjà enregistrée', `La facture ${facture} existe déjà pour ${supplier}.`, 'error')
      return
    }

    const received = Number(quantity)
    const ancienQuantite = Number(produit.stock)
    const ancienCost = Number(produit.purchaseCost ?? unitCost)
    const landedUnitCost = Math.round(Number(unitCost) + Number(shippingCost || 0) / received)
    const weightedCost = ancienQuantite > 0
      ? Math.round((ancienQuantite * ancienCost + received * landedUnitCost) / (ancienQuantite + received))
      : landedUnitCost
    const achatIdentifiant = `ACH-${String(resources.purchases.length + 1).padStart(3, '0')}`
    const date = new Intl.DateTimeFormat('fr-FR').format(new Date())
    const achat: EnregistrementDemo = {
      id: achatIdentifiant,
      supplier,
      invoiceNumber: facture,
      date,
      magasin,
      amount: total,
      status: 'Reçu',
      paid: Number(paidNow || 0),
      product: String(produit.name),
      quantity: received,
    }

    updateRecord('products', {
      ...produit,
      stock: ancienQuantite + received,
      purchaseCost: weightedCost,
      status: ancienQuantite + received > 0 ? 'Actif' : 'Rupture',
    })
    addRecord('stock', {
      id: `MVT-${String(resources.stock.length + 1).padStart(3, '0')}`,
      product: String(produit.name),
      type: 'Réception',
      quantity: received,
      magasin,
      date,
      status: 'Validé',
    })
    addRecord('purchases', achat)

    if (montantDu > 0) {
      const fournisseurEnregistrement = resources.suppliers.find((article) => article.name === supplier && article.store === magasin)
      if (fournisseurEnregistrement) {
        updateRecord('suppliers', {
          ...fournisseurEnregistrement,
          balance: Number(fournisseurEnregistrement.balance) + montantDu,
          status: 'À payer',
        })
      }
    }
    if (Number(paidNow) > 0) {
      addRecord('payments', {
        id: `PAY-${String(resources.payments.length + 1).padStart(3, '0')}`,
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
    notify('Réception enregistrée', `${received} ${String(produit.unit)} reçu(s) dans cette session. Coût moyen estimé : ${formaterArgent(weightedCost)}.`, 'success')
  }

  return (
    <div className="purchases-page">
      <TitrePage eyebrow="Approvisionnement" title="Achats & réceptions" description="Saisissez les factures fournisseurs et réceptionnez les marchandises dans le stock." actions={<Bouton icon={<Plus />} onClick={() => setDialogOpen(true)}>Réceptionner un achat</Bouton>} />
      <div className="purchase-summary">
        <article><span><Truck /></span><div><strong>{filteredAchats.length}</strong><small>Achats dans la liste</small></div></article>
        <article><span><Plus /></span><div><strong>{formaterArgent(filteredAchats.reduce((sum, article) => sum + Number(article.amount), 0))}</strong><small>Montants des achats</small></div></article>
        <article><span className="summary-marker" /><div><strong>Stock à la réception</strong><small>Le stock ne bouge qu’à la validation de la réception.</small></div></article>
      </div>
      <TableauDonnees columns={columns} rows={filteredAchats} />
      {dialogOpen && <FenetreModale title="Réceptionner une facture fournisseur" description="L’enregistrement met à jour le stock et le coût pondéré dans cette session." onClose={() => setDialogOpen(false)} wide>
        <form className="form-grid" onSubmit={recevoirAchat}>
          <label className="form-field"><span>Fournisseur *</span><select required value={supplier} onChange={(evenement) => setSupplier(evenement.target.value)}>{resources.suppliers.map((article) => <option key={article.id}>{String(article.name)}</option>)}</select></label>
          <label className="form-field"><span>Facture fournisseur *</span><input required value={invoiceNumber} onChange={(evenement) => setInvoiceNumber(evenement.target.value)} /></label>
          <label className="form-field"><span>Produit réceptionné *</span><select required value={selectionneProduitIdentifiant} onChange={(evenement) => setProductId(evenement.target.value)}>{magasinProducts.map((article) => <option key={article.id} value={article.id}>{String(article.name)} · {article.stock} {String(article.unit)}</option>)}</select></label>
          <label className="form-field"><span>Magasin de réception *</span>{activeStore === TOUS_MAGASINS
            ? <select required value={magasin} onChange={(evenement) => {
              const suivantMagasin = evenement.target.value
              setSelectedStore(suivantMagasin)
              setProductId(String(resources.products.find((article) => article.store === suivantMagasin)?.id ?? ''))
            }}>{disponibleStores.map((article) => <option key={article.id} value={String(article.name)}>{String(article.name)}</option>)}</select>
            : <input value={magasin} readOnly />}</label>
          <label className="form-field"><span>Quantité reçue *</span><input type="number" min="1" step="1" required value={quantity} onChange={(evenement) => setQuantity(evenement.target.value)} /></label>
          <label className="form-field"><span>Coût d’achat unitaire (Ar) *</span><input type="number" min="1" step="1" required value={unitCost} onChange={(evenement) => setUnitCost(evenement.target.value)} /></label>
          <label className="form-field"><span>Transport (Ar)</span><input type="number" min="0" value={shippingCost} onChange={(evenement) => setShippingCost(evenement.target.value)} /></label>
          <label className="form-field"><span>Règlement immédiat (Ar)</span><input type="number" min="0" value={paidNow} onChange={(evenement) => setPaidNow(evenement.target.value)} /></label>
          {Number(paidNow) > 0 && <label className="form-field"><span>Mode de règlement *</span><select value={paymentMethod} onChange={(evenement) => setPaymentMethod(evenement.target.value)}><option>Espèces</option><option>MVola</option><option>Orange Money</option><option>Airtel Money</option><option>Virement</option><option>Chèque</option></select></label>}
          {Number(paidNow) > 0 && ['MVola', 'Orange Money', 'Airtel Money', 'Virement', 'Chèque'].includes(paymentMethod) && <label className="form-field"><span>Référence transaction *</span><input required value={paymentReference} onChange={(evenement) => setPaymentReference(evenement.target.value)} /></label>}
          <div className="purchase-calculation form-field--full">
            <div><span>Total de la réception</span><strong>{formaterArgent(total)}</strong></div>
            <div><span>Solde fournisseur</span><strong>{formaterArgent(montantDu)}</strong></div>
            <small>{produit ? `Stock actuel : ${produit.stock} ${String(produit.unit)} · Coût moyen estimé après réception : ${formaterArgent((Number(produit.stock) * Number(produit.purchaseCost ?? unitCost) + Number(quantity) * (Number(unitCost) + Number(shippingCost || 0) / Math.max(1, Number(quantity)))) / Math.max(1, Number(produit.stock) + Number(quantity)))}` : 'Sélectionnez un produit pour estimer le coût moyen.'}</small>
          </div>
          <div className="form-actions"><Bouton type="button" variant="secondary" onClick={() => setDialogOpen(false)}>Annuler</Bouton><Bouton type="submit">Valider la réception</Bouton></div>
        </form>
      </FenetreModale>}
    </div>
  )
}
