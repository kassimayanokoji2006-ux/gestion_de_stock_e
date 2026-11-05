import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Barcode, Check, Minus, Plus, Printer, Search, ShoppingCart, Trash2 } from 'lucide-react'
import Button from '../../components/common/Button'
import PageHeading from '../../components/common/PageHeading'
import Modal from '../../components/common/Modal'
import StatusBadge from '../../components/common/StatusBadge'
import { useApp } from '../../contexts/useApp'
import { ALL_STORES } from '../../data/demoData'
import type { DemoRecord } from '../../types'
import { formatMoney } from '../../utils/format'
import './Sales.css'

type CartItem = {
  id: string
  name: string
  code: string
  stock: number
  unit: string
  price: number
  quantity: number
}

function isCartItem(value: unknown): value is CartItem {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return typeof item.id === 'string' &&
    typeof item.name === 'string' &&
    typeof item.code === 'string' &&
    typeof item.stock === 'number' &&
    typeof item.unit === 'string' &&
    typeof item.price === 'number' &&
    typeof item.quantity === 'number'
}

function readSavedCart(store: string) {
  try {
    const savedCart = sessionStorage.getItem(`stockmanager-demo-cart:${encodeURIComponent(store)}`)
    if (!savedCart) return { items: [] as CartItem[], warning: '' }
    const parsed: unknown = JSON.parse(savedCart)
    if (!Array.isArray(parsed) || !parsed.every(isCartItem)) {
      throw new Error('Le panier sauvegardé ne correspond pas au format attendu.')
    }
    return { items: parsed.filter(isCartItem), warning: '' }
  } catch (error) {
    return {
      items: [] as CartItem[],
      warning: error instanceof Error ? error.message : 'Le panier temporaire n’a pas pu être relu.',
    }
  }
}

export default function Sales() {
  const { resources, activeStore, cashSessionOpen, addRecord, updateRecord, notify } = useApp()
  const [query, setQuery] = useState('')
  const [savedCart] = useState(() => readSavedCart(activeStore))
  const [cart, setCart] = useState<CartItem[]>(savedCart.items)
  const [cartWarning, setCartWarning] = useState(savedCart.warning)
  const [customer, setCustomer] = useState('Haja R.')
  const [saleType, setSaleType] = useState<'Détail' | 'Gros'>('Détail')
  const [paymentMethod, setPaymentMethod] = useState('Espèces')
  const [amountReceived, setAmountReceived] = useState('')
  const [receipt, setReceipt] = useState<DemoRecord | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const checkoutLock = useRef(false)
  const storageWarningShown = useRef(false)
  const cartStorageKey = `stockmanager-demo-cart:${encodeURIComponent(activeStore)}`

  function commitCart(nextCart: CartItem[]) {
    setCart(nextCart)
    try {
      sessionStorage.setItem(cartStorageKey, JSON.stringify(nextCart))
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Le navigateur n’a pas pu sauvegarder le panier temporaire.'
      setCartWarning(message)
      if (!storageWarningShown.current) {
        storageWarningShown.current = true
        notify('Panier non sauvegardé', message, 'error')
      }
    }
  }

  const products = resources.products.filter((item) => Number(item.stock) > 0 && item.status !== 'Inactif')
  const filteredProducts = useMemo(() => products.filter((product) => (
    String(product.name).toLocaleLowerCase('fr').includes(query.toLocaleLowerCase('fr')) ||
    String(product.code).toLocaleLowerCase('fr').includes(query.toLocaleLowerCase('fr'))
  )), [products, query])
  const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0)
  const customers = resources.customers
  const selectedCustomer = customers.find((item) => item.name === customer)
  const creditBalance = Number(selectedCustomer?.balance ?? 0)
  const creditLimit = Number(selectedCustomer?.creditLimit ?? 0)
  const creditBlocked = selectedCustomer?.status === 'En retard' || creditLimit <= creditBalance || total > creditLimit - creditBalance
  const canCheckout = Boolean(activeStore) && activeStore !== ALL_STORES && cart.length > 0 && !submitting && (saleType === 'Gros' || cashSessionOpen) &&
    (paymentMethod !== 'Crédit' || !creditBlocked)

  function addProduct(productId: string) {
    const product = products.find((item) => item.id === productId)
    if (!product) return
    const existing = cart.find((item) => item.id === product.id)
    if (existing && existing.quantity >= Number(product.stock)) {
      notify('Stock insuffisant', `Il ne reste que ${product.stock} ${product.unit} de cet article.`, 'error')
      return
    }
    commitCart(existing
      ? cart.map((item) => item.id === productId ? { ...item, quantity: item.quantity + 1 } : item)
      : [...cart, {
        id: product.id,
        code: String(product.code),
        name: String(product.name),
        stock: Number(product.stock),
        unit: String(product.unit),
        price: Number(product.price),
        quantity: 1,
      }])
    setQuery('')
  }

  function onSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter') return
    const match = filteredProducts[0]
    if (match) addProduct(match.id)
    else notify('Produit introuvable', 'Aucun article de démonstration ne correspond à cette recherche ou à ce code.', 'error')
  }

  function updateQuantity(productId: string, delta: number) {
    const item = cart.find((current) => current.id === productId)
    if (!item) return
    const nextQuantity = item.quantity + delta
    if (nextQuantity <= 0) {
      commitCart(cart.filter((currentItem) => currentItem.id !== productId))
      return
    }
    if (nextQuantity > item.stock) {
      notify('Stock insuffisant', `Quantité disponible : ${item.stock} ${item.unit}.`, 'error')
      return
    }
    commitCart(cart.map((currentItem) => currentItem.id === productId ? { ...currentItem, quantity: nextQuantity } : currentItem))
  }

  function checkout() {
    if (checkoutLock.current || !canCheckout) return
    if (activeStore === ALL_STORES) {
      notify('Magasin requis', 'Sélectionnez un magasin précis avant de valider la vente.', 'error')
      return
    }
    if (paymentMethod === 'Crédit' && (!selectedCustomer || customer === 'Client comptoir' || creditBlocked)) {
      notify('Crédit indisponible', 'Choisissez un client admissible disposant d’un plafond suffisant.', 'error')
      return
    }
    if (paymentMethod === 'Espèces' && Number(amountReceived) < total) {
      notify('Paiement incomplet', 'Le montant reçu doit couvrir le total de la vente.', 'error')
      return
    }

    checkoutLock.current = true
    setSubmitting(true)
    const storeCode = activeStore.replace(/[^A-Z0-9]/gi, '').slice(0, 3).toUpperCase()
    const saleId = `FAC-DEMO-${storeCode}-${String(resources.sales.length + 1).padStart(3, '0')}`
    const sale: DemoRecord = {
      id: saleId,
      customer,
      seller: 'Rado R.',
      store: activeStore,
      total,
      date: new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date()),
      method: paymentMethod,
      status: paymentMethod === 'Crédit' ? 'En cours' : 'Payée',
    }
    cart.forEach((item) => {
      const product = resources.products.find((current) => current.id === item.id)
      if (product) updateRecord('products', { ...product, stock: Number(product.stock) - item.quantity })
    })
    addRecord('sales', sale)
    if (paymentMethod === 'Crédit') {
      addRecord('receivables', {
        id: saleId,
        customer,
        dueDate: new Intl.DateTimeFormat('fr-FR').format(new Date(new Date().getTime() + 30 * 24 * 60 * 60 * 1000)),
        amount: total,
        paid: 0,
        status: 'En cours',
      })
    }
    setReceipt(sale)
    commitCart([])
    setAmountReceived('')
    setSubmitting(false)
    checkoutLock.current = false
    notify('Vente de démonstration créée', `${saleId} · ${formatMoney(total)} · non envoyée au serveur.`, 'success')
  }

  return (
    <div className="sales-page">
      <PageHeading eyebrow="Point de vente" title="Nouvelle vente" description="Scannez ou recherchez un produit pour composer la facture." actions={<Link className="sales-history-link" to="/reports">Historique des ventes <ArrowRight /></Link>} />
      <div className="sales-demo-banner"><span className="demo-dot" /> Mode démonstration · aucune facture réelle ni impression fiscale</div>
      {!cashSessionOpen && saleType === 'Détail' && (
        <div className="cash-required-banner"><span>Une session de caisse doit être ouverte pour valider une vente au détail.</span><Link to="/cash">Ouvrir la caisse <ArrowRight /></Link></div>
      )}
      {activeStore === ALL_STORES && <div className="cash-required-banner"><span>Choisissez un magasin précis pour créer une vente.</span></div>}
      {cartWarning && <div className="cart-storage-warning">Le panier temporaire n’a pas pu être conservé : {cartWarning}</div>}
      <div className="sales-workspace">
        <section className="sales-product-panel">
          <div className="sales-mode-switch" role="group" aria-label="Type de vente">
            {(['Détail', 'Gros'] as const).map((type) => <button type="button" className={saleType === type ? 'sales-mode--active' : ''} key={type} onClick={() => {
              setSaleType(type)
              const firstMatchingCustomer = type === 'Gros'
                ? customers.find((item) => item.type === 'Gros')
                : customers.find((item) => item.type === 'Détail')
              setCustomer(firstMatchingCustomer ? String(firstMatchingCustomer.name) : 'Client comptoir')
            }}>{type === 'Détail' ? 'Vente au détail' : 'Vente en gros'}</button>)}
          </div>
          <label className="sales-search">
            <Barcode />
            <span className="sr-only">Rechercher ou scanner un code produit</span>
            <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={onSearchKeyDown} placeholder="Scanner un code-barres ou rechercher un produit…" />
            <Search />
          </label>
          <div className="sales-product-list">
            {filteredProducts.map((product) => (
              <button type="button" className="sales-product-card" key={product.id} onClick={() => addProduct(product.id)}>
                <span className="sales-product-icon"><ShoppingCart /></span>
                <span className="sales-product-info"><strong>{String(product.name)}</strong><small>{String(product.code)} · {Number(product.stock)} {String(product.unit)} disponibles</small></span>
                <b>{formatMoney(Number(product.price))}</b>
                <span className="sales-add-icon"><Plus /></span>
              </button>
            ))}
            {filteredProducts.length === 0 && <div className="sales-no-products">Aucun produit trouvé. Vérifiez le nom ou le code saisi.</div>}
          </div>
        </section>

        <aside className="sales-cart-panel">
          <div className="sales-cart-heading"><div><h2>Panier</h2><p>{cart.reduce((sum, item) => sum + item.quantity, 0)} article(s)</p></div><button type="button" className="icon-button" disabled={cart.length === 0} aria-label="Vider le panier" onClick={() => commitCart([])}><Trash2 /></button></div>
          <label className="sales-customer-field">
            <span>Client</span>
            <select value={customer} onChange={(event) => setCustomer(event.target.value)}>
              <option>Client comptoir</option>
              {customers.filter((item) => saleType === 'Détail' || item.type === 'Gros').map((item) => <option key={item.id}>{String(item.name)}</option>)}
            </select>
          </label>
          {saleType === 'Gros' && <div className="wholesale-note">Prix de gros à configurer — les exemples utilisent le prix de détail disponible.</div>}
          <div className="sales-cart-items">
            {cart.map((item) => (
              <div className="sales-cart-item" key={item.id}>
                <div className="cart-item-heading"><strong>{item.name}</strong><button type="button" aria-label={`Retirer ${item.name}`} onClick={() => updateQuantity(item.id, -item.quantity)}><Trash2 /></button></div>
                <div className="cart-item-detail">
                  <div className="quantity-stepper">
                    <button type="button" aria-label={`Diminuer ${item.name}`} onClick={() => updateQuantity(item.id, -1)}><Minus /></button>
                    <span>{item.quantity}</span>
                    <button type="button" aria-label={`Augmenter ${item.name}`} onClick={() => updateQuantity(item.id, 1)}><Plus /></button>
                  </div>
                  <span>{formatMoney(item.price * item.quantity)}</span>
                </div>
              </div>
            ))}
            {cart.length === 0 && <div className="cart-empty"><ShoppingCart /><strong>Votre panier est vide</strong><span>Ajoutez des produits pour commencer.</span></div>}
          </div>
          <div className="sales-totals">
            <div><span>Sous-total</span><span>{formatMoney(total)}</span></div>
            <div><span>Remise</span><span>0 Ar</span></div>
            <div className="sales-grand-total"><strong>Total à payer</strong><strong>{formatMoney(total)}</strong></div>
          </div>
          <label className="sales-payment-field">
            <span>Mode de règlement</span>
            <select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}>
              <option>Espèces</option><option>MVola</option><option>Orange Money</option><option>Airtel Money</option><option>Virement</option><option>Crédit</option>
            </select>
          </label>
          {paymentMethod === 'Espèces' && (
            <label className="sales-payment-field">
              <span>Montant reçu (Ar)</span>
              <input inputMode="numeric" min="0" type="number" value={amountReceived} onChange={(event) => setAmountReceived(event.target.value)} placeholder="Saisir le montant reçu" />
              {Number(amountReceived) >= total && total > 0 && <small>Monnaie à rendre : {formatMoney(Number(amountReceived) - total)}</small>}
            </label>
          )}
          {paymentMethod === 'Crédit' && (
            <div className={`credit-check ${creditBlocked ? 'credit-check--blocked' : ''}`}>
              <StatusBadge status={creditBlocked ? 'En retard' : 'À jour'} />
              <span>{creditBlocked ? 'Crédit bloqué : retard ou plafond dépassé.' : `Plafond disponible : ${formatMoney(creditLimit - creditBalance)}`}</span>
            </div>
          )}
          <Button className="sales-checkout-button" disabled={!canCheckout} icon={<Check />} onClick={checkout}>
            {submitting ? 'Validation…' : `Valider la vente · ${formatMoney(total)}`}
          </Button>
          <p className="sales-safe-note">Les prix affichés sont figés pour ce panier. La vente est simulée localement.</p>
        </aside>
      </div>
      <section className="sales-recent">
        <div className="sales-recent-heading"><div><h2>Ventes récentes</h2><p>Factures d’exemple et opérations créées dans cette session.</p></div><Link to="/receivables">Voir les créances <ArrowRight /></Link></div>
        <div className="sales-recent-list">
          {resources.sales.slice(0, 4).map((sale) => <div key={sale.id}><strong>{String(sale.id)}</strong><span>{String(sale.customer)}</span><span>{formatMoney(Number(sale.total))}</span><StatusBadge status={String(sale.status)} /></div>)}
        </div>
      </section>
      {receipt && (
        <Modal title="Vente enregistrée en démonstration" description={`${String(receipt.id)} · Aucune facture officielle n’a été créée.`} onClose={() => setReceipt(null)}>
          <div className="receipt-preview">
            <span>ENTREPRISE RAVAKA</span><strong>Reçu de vente (exemple)</strong>
            <div><span>Facture</span><b>{String(receipt.id)}</b></div>
            <div><span>Client</span><b>{String(receipt.customer)}</b></div>
            <div><span>Mode de paiement</span><b>{String(receipt.method)}</b></div>
            <div className="receipt-total"><span>Total</span><strong>{formatMoney(Number(receipt.total))}</strong></div>
            <p>Document de démonstration sans valeur comptable.</p>
          </div>
          <div className="receipt-print">
            <strong>ENTREPRISE RAVAKA</strong>
            <span>REÇU DE VENTE — DÉMONSTRATION</span>
            <hr />
            <div>Facture : {String(receipt.id)}</div>
            <div>Client : {String(receipt.customer)}</div>
            <div>Mode : {String(receipt.method)}</div>
            <hr />
            <strong>Total : {formatMoney(Number(receipt.total))}</strong>
            <p>Document d’exemple sans valeur comptable ou fiscale.</p>
          </div>
          <div className="form-actions"><Button variant="secondary" onClick={() => setReceipt(null)}>Fermer</Button><Button icon={<Printer />} onClick={() => window.print()}>Imprimer l’aperçu</Button></div>
        </Modal>
      )}
    </div>
  )
}
