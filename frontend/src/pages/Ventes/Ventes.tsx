import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Barcode, Check, Grid2X2, History, Minus, Package, Plus, Printer, RefreshCw, Search, ShoppingBag, ShoppingCart, Trash2, X } from 'lucide-react'
import Bouton from '../../composants/commun/Bouton'
import TitrePage from '../../composants/commun/TitrePage'
import FenetreModale from '../../composants/commun/FenetreModale'
import BadgeStatut from '../../composants/commun/BadgeStatut'
import { useApp } from '../../contextes/utiliserApplication'
import { TOUS_MAGASINS } from '../../donnees/donneesDemo'
import { apiClient } from '../../services/api'
import type { EnregistrementDemo } from '../../types'
import { formaterArgent, formaterDateEtHeure, formaterQuantite } from '../../utilitaires/formatage'
import './Ventes.css'

type ArticlePanier = {
  id: string
  name: string
  code: string
  stock: number
  unit: string
  price: number
  quantity: number
}

type ArticleVendu = {
  id: string
  name: string
  unit: string
  price: number
  quantity: number
  total: number
}

function lireArticlesVendus(valeur: unknown): ArticleVendu[] {
  let articles: unknown = valeur
  try {
    if (typeof valeur === 'string') articles = JSON.parse(valeur)
  } catch {
    return []
  }
  if (!Array.isArray(articles)) return []
  return articles.flatMap((item: unknown, index: number) => {
    if (typeof item !== 'object' || item === null) return []
    const name = 'name' in item && typeof item.name === 'string'
      ? item.name
      : 'product_name_snapshot' in item && typeof item.product_name_snapshot === 'string'
        ? item.product_name_snapshot
        : ''
    const unit = 'unit' in item && typeof item.unit === 'string'
      ? item.unit
      : 'unit_snapshot' in item && typeof item.unit_snapshot === 'string'
        ? item.unit_snapshot
        : ''
    const price = Number('price' in item ? item.price : 'unit_price' in item ? item.unit_price : NaN)
    const quantity = Number('quantity' in item ? item.quantity : NaN)
    if (!name || !unit || !Number.isFinite(price) || !Number.isFinite(quantity)) return []
    const lineTotal = Number('line_total' in item ? item.line_total : NaN)
    return [{
      id: String('id' in item ? item.id : index),
      name,
      unit,
      price,
      quantity,
      total: Number.isFinite(lineTotal) ? lineTotal : price * quantity,
    }]
  })
}

function lireMontant(valeur: unknown, valeurParDefaut = 0) {
  const montant = Number(valeur)
  return Number.isFinite(montant) ? montant : valeurParDefaut
}

function ContenuRecu({ vente, articles, caissier, companyName }: { vente: EnregistrementDemo; articles: ArticleVendu[]; caissier: string; companyName: string }) {
  const sousTotalArticles = articles.reduce((somme, article) => somme + article.total, 0)
  const sousTotal = lireMontant(vente.subtotal, sousTotalArticles)
  const remise = lireMontant(vente.discount_amount)
  const tva = lireMontant(vente.tax_amount)
  const total = lireMontant(vente.total_amount ?? vente.total, sousTotal - remise + tva)
  const dateLisible = formaterDateEtHeure(String(vente.date ?? ''))

  return (
    <div className="receipt-paper">
      <header className="receipt-brand"><span className="receipt-brand-mark" aria-hidden="true">{companyName.charAt(0).toUpperCase()}</span><strong>{companyName}</strong></header>
      <h3>REÇU DE VENTE</h3>
      <p className="receipt-number">N° Reçu : <strong>#{String(vente.id)}</strong></p>
      <div className="receipt-meta">
        <div><strong>{dateLisible?.date ?? '—'}</strong></div>
        {dateLisible && <div><strong>{dateLisible.heure}</strong></div>}
        <div><span>Magasin</span><strong>{String(vente.store ?? 'Non renseigné')}</strong></div>
        <div><span>Caissier</span><strong>{String(vente.seller || caissier || 'Non renseigné')}</strong></div>
        <div><span>Client</span><strong>{String(vente.customer ?? 'Client comptoir')}</strong></div>
        <div><span>Paiement</span><strong>{String(vente.method || 'Non renseigné')}</strong></div>
      </div>
      <div className="receipt-table">
        <div className="receipt-table-head"><span>Produit</span><span>Qté</span><span>P.U.</span><span>Total</span></div>
        {articles.length > 0 ? articles.map((article) => (
          <div className="receipt-table-row" key={article.id}>
            <span className="receipt-product-name">{article.name}</span>
            <span>{formaterQuantite(article.quantity)} {article.unit}</span>
            <span>{formaterArgent(article.price)}</span>
            <strong>{formaterArgent(article.total)}</strong>
          </div>
        )) : <p className="receipt-items-unavailable">Détail des articles non disponible.</p>}
      </div>
      <div className="receipt-summary">
        <div><span>Sous-total</span><strong>{formaterArgent(sousTotal)}</strong></div>
        <div><span>Remise</span><strong>{formaterArgent(remise)}</strong></div>
        <div><span>TVA</span><strong>{formaterArgent(tva)}</strong></div>
      </div>
      <div className="receipt-grand-total"><strong>TOTAL À PAYER</strong><strong>{formaterArgent(total)}</strong></div>
      <footer className="receipt-thanks"><strong>Merci pour votre achat !</strong><span>À bientôt chez {companyName} !</span></footer>
    </div>
  )
}

function mapPaymentMethod(method: string) {
  const methods: Record<string, string> = {
    'Espèces': 'cash',
    MVola: 'mvola',
    'Orange Money': 'orange_money',
    'Airtel Money': 'airtel_money',
    Virement: 'bank_transfer',
    Chèque: 'cheque',
    'Carte bancaire': 'card',
    Crédit: 'credit',
  }
  return methods[method] ?? 'cash'
}

function estCartArticle(valeur: unknown): valeur is ArticlePanier {
  if (typeof valeur !== 'object' || valeur === null) return false
  const article = valeur as Record<string, unknown>
  return typeof article.id === 'string' &&
    typeof article.name === 'string' &&
    typeof article.code === 'string' &&
    typeof article.stock === 'number' &&
    typeof article.unit === 'string' &&
    typeof article.price === 'number' &&
    typeof article.quantity === 'number'
}

function lireSavedCart(magasin: string) {
  try {
    const savedCart = sessionStorage.getItem(`stockmanager-cart:${encodeURIComponent(magasin)}`)
    if (!savedCart) return { items: [] as ArticlePanier[], warning: '' }
    const parsed: unknown = JSON.parse(savedCart)
    if (!Array.isArray(parsed) || !parsed.every(estCartArticle)) {
      throw new Error('Le panier sauvegardé ne correspond pas au format attendu.')
    }
    return { items: parsed.filter(estCartArticle), warning: '' }
  } catch (erreur) {
    return {
      items: [] as ArticlePanier[],
      warning: erreur instanceof Error ? erreur.message : 'Le panier temporaire n’a pas pu être relu.',
    }
  }
}

export default function Ventes() {
  const { resources, activeStore, currentAccount, cashSessionOpen, cashSessionNeedsClosing, notify, refreshData, refreshSalesData, hasPermission, companyName } = useApp()
  const [query, setQuery] = useState('')
  const [catalogView, setCatalogView] = useState<'search' | 'categories'>('search')
  const [selectedCategory, setSelectedCategory] = useState('Toutes les catégories')
  const [mobileCartOpen, setMobileCartOpen] = useState(false)
  const [savedCart] = useState(() => lireSavedCart(activeStore))
  const [cart, setCart] = useState<ArticlePanier[]>(savedCart.items)
  const [cartWarning, setCartWarning] = useState(savedCart.warning)
  const [customer, setCustomer] = useState('Comptoir')
  const [selectedCustomer, setSelectedCustomer] = useState<EnregistrementDemo | null>(null)
  const [customerSuggestions, setCustomerSuggestions] = useState<EnregistrementDemo[]>([])
  const [customerSearchOpen, setCustomerSearchOpen] = useState(false)
  const [customerSearchError, setCustomerSearchError] = useState(false)
  const [customerSearchLoading, setCustomerSearchLoading] = useState(false)
  const [saleType, setSaleType] = useState<'Détail' | 'Gros'>('Détail')
  const [paymentMethod, setPaymentMethod] = useState('Espèces')
  const [amountReceived, setAmountReceived] = useState<string | undefined>()
  const [receipt, setReceipt] = useState<EnregistrementDemo | null>(null)
  const [afficherToutesVentes, setAfficherToutesVentes] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [refreshingSales, setRefreshingSales] = useState(false)
  const [salesLoadState, setSalesLoadState] = useState<'loading' | 'ready' | 'error'>('loading')
  const receiptPrintRef = useRef<HTMLDivElement>(null)
  const encaisserVerrou = useRef(false)
  const storageAvertissementShown = useRef(false)
  const cartStorageCle = `stockmanager-cart:${encodeURIComponent(activeStore)}`

  function imprimerRecu() {
    const elementRecu = receiptPrintRef.current
    const hauteurEnMm = elementRecu
      ? elementRecu.getBoundingClientRect().height * 25.4 / 96
      : 0
    if (!Number.isFinite(hauteurEnMm) || hauteurEnMm <= 0) {
      notify('Impression impossible', 'La hauteur du reçu n’a pas pu être déterminée. Fermez puis rouvrez le détail de la vente.', 'error')
      return
    }

    let stylePage = document.querySelector<HTMLStyleElement>('#receipt-page-size')
    if (!stylePage) {
      stylePage = document.createElement('style')
      stylePage.id = 'receipt-page-size'
      document.head.append(stylePage)
    }
    const hauteurPage = Math.ceil(hauteurEnMm * 10) / 10
    stylePage.textContent = `@page receipt { size: 80mm ${hauteurPage}mm; margin: 0; }`
    window.print()
  }

  function validerCart(suivantCart: ArticlePanier[]) {
    setCart(suivantCart)
    try {
      sessionStorage.setItem(cartStorageCle, JSON.stringify(suivantCart))
    } catch (erreur) {
      const message = erreur instanceof Error ? erreur.message : 'Le navigateur n’a pas pu sauvegarder le panier temporaire.'
      setCartWarning(message)
      if (!storageAvertissementShown.current) {
        storageAvertissementShown.current = true
        notify('Panier non sauvegardé', message, 'error')
      }
    }
  }

  const products = resources.products.filter((article) => Number(article.stock) > 0 && article.status !== 'Inactif')
  const productCategories = useMemo(() => [
    'Toutes les catégories',
    ...new Set(products.map((product) => String(product.category ?? 'Autres'))),
  ], [products])
  const filteredProducts = useMemo(() => products.filter((produit) => (
    String(produit.name).toLocaleLowerCase('fr').includes(query.toLocaleLowerCase('fr')) ||
    String(produit.code).toLocaleLowerCase('fr').includes(query.toLocaleLowerCase('fr'))
  ) && (selectedCategory === 'Toutes les catégories' || String(produit.category ?? 'Autres') === selectedCategory)), [products, query, selectedCategory])
  const salesRecentes = useMemo(() => [...resources.sales].sort((a, b) => {
    const dateA = Date.parse(String(a.date ?? ''))
    const dateB = Date.parse(String(b.date ?? ''))
    return (Number.isNaN(dateB) ? 0 : dateB) - (Number.isNaN(dateA) ? 0 : dateA)
  }), [resources.sales])
  const customers = resources.customers
  useEffect(() => {
    const nom = customer.trim()
    if (!nom || nom.toLocaleLowerCase('fr') === 'comptoir' || nom.toLocaleLowerCase('fr') === 'client comptoir') return

    const controller = new AbortController()
    const timeout = window.setTimeout(() => {
      setCustomerSearchLoading(true)
      setCustomerSearchError(false)
      void apiClient.get<Record<string, unknown>[]>('/customers/', {
        params: { search: nom },
        signal: controller.signal,
      }).then(({ data }) => {
        const clientsConnus = new Map(customers.map((client) => [String(client.id), client]))
        setCustomerSuggestions(data
          .filter((row) => row.status === 'active' && typeof row.name === 'string')
          .map((row) => {
            const clientConnu = clientsConnus.get(String(row.id))
            return {
              id: String(row.id),
              name: String(row.name),
              type: row.customer_type === 'wholesale' ? 'Gros' : 'Détail',
              creditLimit: Number(row.credit_limit ?? 0),
              balance: Number(clientConnu?.balance ?? 0),
              status: 'Actif',
            }
          }))
      }).catch(() => {
        if (!controller.signal.aborted) {
          setCustomerSuggestions([])
          setCustomerSearchError(true)
        }
      }).finally(() => {
        if (!controller.signal.aborted) setCustomerSearchLoading(false)
      })
    }, 250)

    return () => {
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [customer, customers])
  useEffect(() => {
    let active = true
    void refreshSalesData(true).then((success) => {
      if (active) setSalesLoadState(success ? 'ready' : 'error')
    })
    return () => { active = false }
  }, [refreshSalesData])
  const total = cart.reduce((sum, article) => sum + article.price * article.quantity, 0)
  const receivedAmount = Number(amountReceived ?? total)
  const receiptArticles = receipt ? lireArticlesVendus(receipt.items) : []
  const nomClientComptoir = !customer.trim() || ['comptoir', 'client comptoir'].includes(customer.trim().toLocaleLowerCase('fr'))
  const selectionneClient = nomClientComptoir ? undefined : selectedCustomer ?? customers.find((article) => (
    String(article.name).trim().toLocaleLowerCase('fr') === customer.trim().toLocaleLowerCase('fr')
  ))
  const nomClientVente = nomClientComptoir ? 'Comptoir' : String(selectionneClient?.name ?? customer.trim())
  const creditSolde = Number(selectionneClient?.balance ?? 0)
  const creditLimit = Number(selectionneClient?.creditLimit ?? 0)
  const creditBloque = selectionneClient?.status === 'En retard' || creditLimit <= creditSolde || total > creditLimit - creditSolde
  const peutEncaisser = Boolean(activeStore) && activeStore !== TOUS_MAGASINS && cart.length > 0 && !submitting && cashSessionOpen &&
    hasPermission('Vendre') && (paymentMethod !== 'Crédit' || !creditBloque || hasPermission('Débloquer un crédit'))
  const nombreArticlesPanier = cart.reduce((sum, article) => sum + article.quantity, 0)

  function ouvrirRechercheScanner() {
    setCatalogView('search')
    document.querySelector<HTMLInputElement>('.sales-search input')?.focus()
  }

  function ajouterProduit(produitIdentifiant: string) {
    const produit = products.find((article) => article.id === produitIdentifiant)
    if (!produit) return
    const existant = cart.find((article) => article.id === produit.id)
    if (existant && existant.quantity >= Number(produit.stock)) {
      notify('Stock insuffisant', `Il ne reste que ${produit.stock} ${produit.unit} de cet article.`, 'error')
      return
    }
    validerCart(existant
      ? cart.map((article) => article.id === produitIdentifiant ? { ...article, quantity: article.quantity + 1 } : article)
      : [...cart, {
        id: produit.id,
        code: String(produit.code),
        name: String(produit.name),
        stock: Number(produit.stock),
        unit: String(produit.unit),
        price: Number(produit.price),
        quantity: 1,
      }])
    setQuery('')
  }

  function lorsDeRechercherCleDown(evenement: KeyboardEvent<HTMLInputElement>) {
    if (evenement.key !== 'Enter') return
    const correspondance = filteredProducts[0]
    if (correspondance) ajouterProduit(correspondance.id)
    else notify('Produit introuvable', 'Aucun article ne correspond à cette recherche ou à ce code.', 'error')
  }

  function mettreAJourQuantite(produitIdentifiant: string, delta: number) {
    const article = cart.find((actuel) => actuel.id === produitIdentifiant)
    if (!article) return
    const suivantQuantite = article.quantity + delta
    if (suivantQuantite <= 0) {
      validerCart(cart.filter((actuelArticle) => actuelArticle.id !== produitIdentifiant))
      return
    }
    if (suivantQuantite > article.stock) {
      notify('Stock insuffisant', `Quantité disponible : ${article.stock} ${article.unit}.`, 'error')
      return
    }
    validerCart(cart.map((actuelArticle) => actuelArticle.id === produitIdentifiant ? { ...actuelArticle, quantity: suivantQuantite } : actuelArticle))
  }

  async function actualiserVentes() {
    if (refreshingSales) return
    setRefreshingSales(true)
    try {
      const success = await refreshSalesData()
      setSalesLoadState(success ? 'ready' : 'error')
    } finally {
      setRefreshingSales(false)
    }
  }

  async function annulerVente(vente: EnregistrementDemo) {
    if (!hasPermission('Annuler une vente') || !vente.databaseId) return
    const reason = window.prompt(`Motif d’annulation de ${String(vente.id)} ?`)
    if (!reason?.trim()) return
    try {
      await apiClient.post(`/sales/${vente.databaseId}/cancel/`, { reason: reason.trim() })
      const [, salesUpdated] = await Promise.all([refreshData(), refreshSalesData(true)])
      setSalesLoadState(salesUpdated ? 'ready' : 'error')
      notify('Vente annulée', 'Le stock et les mouvements de paiement associés ont été mis à jour.', 'success')
    } catch {
      notify('Annulation refusée', 'La vente n’a pas pu être annulée. Vérifiez vos droits et son statut.', 'error')
    }
  }

  async function encaisser() {
    if (encaisserVerrou.current || !peutEncaisser) return
    if (activeStore === TOUS_MAGASINS) {
      notify('Magasin requis', 'Sélectionnez un magasin précis avant de valider la vente.', 'error')
      return
    }
    if (paymentMethod === 'Crédit' && (!selectionneClient || creditBloque)) {
      notify('Crédit indisponible', 'Choisissez un client admissible disposant d’un plafond suffisant.', 'error')
      return
    }
    if (paymentMethod === 'Espèces' && receivedAmount < total) {
      notify('Paiement incomplet', 'Le montant reçu doit couvrir le total de la vente.', 'error')
      return
    }

    const magasin = resources.stores.find((entry) => entry.name === activeStore)
    if (!magasin) {
      notify('Magasin introuvable', 'Rechargez les données ou sélectionnez un magasin valide.', 'error')
      return
    }
    encaisserVerrou.current = true
    setSubmitting(true)
    try {
      const { data } = await apiClient.post<Record<string, unknown>>('/sales/checkout/', {
        store: Number(magasin.id),
        customer: selectionneClient ? Number(selectionneClient.id) : null,
        customer_name: !selectionneClient && !nomClientComptoir ? customer.trim() : '',
        sale_type: saleType === 'Gros' ? 'wholesale' : 'retail',
        method: mapPaymentMethod(paymentMethod),
        amount_received: receivedAmount,
        items: cart.map((article) => ({ product: Number(article.id), quantity: article.quantity })),
      })
      const vente: EnregistrementDemo = {
        id: String(data.sale_number ?? data.id),
        cashSessionId: String(data.cash_session ?? ''),
        customer: nomClientVente,
        store: activeStore,
        seller: String(currentAccount.name ?? ''),
        method: paymentMethod,
        total: Number(data.total_amount ?? total),
        total_amount: Number(data.total_amount ?? total),
        subtotal: Number(data.subtotal ?? total),
        discount_amount: Number(data.discount_amount ?? 0),
        tax_amount: Number(data.tax_amount ?? 0),
        date: String(data.sold_at ?? new Date().toISOString()),
        status: 'Payée',
        items: JSON.stringify(cart.map(({ id, name, unit, price, quantity }) => ({ id, name, unit, price, quantity }))),
      }
      const [, salesUpdated] = await Promise.all([refreshData(), refreshSalesData(true)])
      setSalesLoadState(salesUpdated ? 'ready' : 'error')
      setReceipt(vente)
      validerCart([])
      setAmountReceived(undefined)
      setCustomer('Comptoir')
      setSelectedCustomer(null)
      setCustomerSuggestions([])
      setCustomerSearchError(false)
      setCustomerSearchLoading(false)
      notify(
        'Vente enregistrée',
        `${vente.id} · ${formaterArgent(Number(vente.total))} · enregistrée dans la base de données.`,
        'success',
      )
    } catch {
      notify('Vente non enregistrée', 'Le serveur a refusé la vente. Vérifiez la caisse, le stock et le paiement.', 'error')
    } finally {
      setSubmitting(false)
      encaisserVerrou.current = false
    }
  }

  return (
    <div className="sales-page">
      <div className="sales-hero">
        <span className="sales-hero-icon"><ShoppingBag aria-hidden="true" /></span>
        <TitrePage eyebrow="Point de vente" title="Nouvelle vente" description="Scannez ou recherchez un produit pour commencer la vente." actions={<Link className="sales-history-link" to="/reports"><History aria-hidden="true" /> Historique des ventes <ArrowRight /></Link>} />
        <div className="sales-hero-decoration" aria-hidden="true"><ShoppingBag /><Package /></div>
      </div>
      {!cashSessionOpen && (
        <div className="cash-required-banner" role="status">
          <span>{cashSessionNeedsClosing ? 'Clôturez la session de caisse de la veille avant de vendre.' : 'Une session de caisse doit être ouverte avant de valider une vente.'}</span>
          <Link to="/cash">{cashSessionNeedsClosing ? 'Clôturer la caisse' : 'Ouvrir la caisse'} <ArrowRight /></Link>
        </div>
      )}
      {activeStore === TOUS_MAGASINS && <div className="cash-required-banner" role="status"><span>Choisissez un magasin précis pour créer une vente.</span></div>}
      {cartWarning && <div className="cart-storage-warning">Le panier temporaire n’a pas pu être conservé : {cartWarning}</div>}
      <div className="sales-workspace">
        <section className="sales-product-panel">
          <div className="sales-catalog-toolbar">
            <div className="sales-catalog-tabs" role="tablist" aria-label="Catalogue des produits">
              <button type="button" role="tab" aria-selected={catalogView === 'search'} className={catalogView === 'search' ? 'sales-catalog-tab sales-catalog-tab--active' : 'sales-catalog-tab'} onClick={ouvrirRechercheScanner}><Barcode aria-hidden="true" /> Scanner / Recherche</button>
              <button type="button" role="tab" aria-selected={catalogView === 'categories'} className={catalogView === 'categories' ? 'sales-catalog-tab sales-catalog-tab--active' : 'sales-catalog-tab'} onClick={() => setCatalogView('categories')}><Grid2X2 aria-hidden="true" /> Catégories</button>
            </div>
            <div className="sales-mode-switch" role="group" aria-label="Type de vente">
              {(['Détail', 'Gros'] as const).map((type) => <button type="button" className={saleType === type ? 'sales-mode--active' : ''} key={type} onClick={() => {
                setSaleType(type)
              }}>{type === 'Détail' ? 'Vente au détail' : 'Vente en gros'}</button>)}
            </div>
          </div>
          <div className="sales-catalog-controls">
            <label className="sales-search">
              <Search aria-hidden="true" />
              <span className="sr-only">Rechercher ou scanner un code produit</span>
              <input autoFocus value={query} onChange={(evenement) => setQuery(evenement.target.value)} onKeyDown={lorsDeRechercherCleDown} placeholder="Rechercher par nom, référence ou scanner un code…" />
              {query && <button type="button" className="sales-search-clear" aria-label="Effacer la recherche" onClick={() => setQuery('')}><X aria-hidden="true" /></button>}
            </label>
            <button type="button" className="sales-scan-button" aria-label="Activer le lecteur de code-barres" title="Placez le curseur ici puis scannez un code-barres" onClick={ouvrirRechercheScanner}><Barcode aria-hidden="true" /></button>
          </div>
          {catalogView === 'categories' && (
            <div className="sales-category-filters" role="group" aria-label="Filtrer par catégorie">
              {productCategories.map((category) => <button type="button" key={category} className={selectedCategory === category ? 'sales-category-chip sales-category-chip--active' : 'sales-category-chip'} aria-pressed={selectedCategory === category} onClick={() => setSelectedCategory(category)}>{category}</button>)}
            </div>
          )}
          <div className="sales-product-list">
            {filteredProducts.map((produit) => (
              <button type="button" className="sales-product-card" key={produit.id} onClick={() => ajouterProduit(produit.id)}>
                <span className="sales-product-icon"><Package aria-hidden="true" /></span>
                <span className="sales-product-info"><strong>{String(produit.name)}</strong><small>{String(produit.code)} <i /> Stock : {formaterQuantite(Number(produit.stock))} {String(produit.unit)}</small></span>
                <b>{formaterArgent(Number(produit.price))}</b>
                <span className="sales-add-icon" aria-hidden="true"><Plus /></span>
              </button>
            ))}
            {filteredProducts.length === 0 && <div className="sales-no-products"><Package aria-hidden="true" /><strong>Aucun produit trouvé</strong><span>Vérifiez votre recherche ou choisissez une autre catégorie.</span></div>}
          </div>
        </section>

        <aside className={`sales-cart-panel${mobileCartOpen ? ' sales-cart-panel--mobile-open' : ''}`}>
          <div className="sales-cart-heading"><div className="sales-cart-heading-title"><ShoppingCart aria-hidden="true" /><span><h2>Panier</h2><p>{nombreArticlesPanier} article(s)</p></span></div><div className="sales-cart-heading-actions"><button type="button" className="sales-clear-cart" disabled={cart.length === 0} onClick={() => validerCart([])}><Trash2 aria-hidden="true" /> Vider</button><button type="button" className="sales-cart-close" aria-label="Fermer le panier" onClick={() => setMobileCartOpen(false)}><X aria-hidden="true" /></button></div></div>
          <label className="sales-customer-field">
            <span>Client</span>
            <span className="sales-customer-control">
              <input
                type="text"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={customerSearchOpen && customerSuggestions.length > 0}
                aria-controls="sales-customer-suggestions"
                value={customer}
                onFocus={(event) => {
                  setCustomerSearchOpen(true)
                  if (customer === 'Comptoir') event.currentTarget.select()
                }}
                onBlur={() => {
                  setCustomerSearchOpen(false)
                  if (!customer.trim()) {
                    setCustomer('Comptoir')
                    setSelectedCustomer(null)
                    setCustomerSuggestions([])
                    setCustomerSearchError(false)
                    setCustomerSearchLoading(false)
                  }
                }}
                onChange={(evenement) => {
                  setCustomer(evenement.target.value)
                  setSelectedCustomer(null)
                  setCustomerSuggestions([])
                  setCustomerSearchError(false)
                  setCustomerSearchLoading(false)
                  setCustomerSearchOpen(true)
                }}
                placeholder="Comptoir ou nom du client"
              />
              {customerSearchOpen && customerSuggestions.length > 0 && (
                <ul className="sales-customer-suggestions" id="sales-customer-suggestions" role="listbox">
                  {customerSuggestions.map((client) => (
                    <li key={String(client.id)} role="presentation">
                      <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => {
                        setCustomer(String(client.name))
                        setSelectedCustomer(client)
                        setCustomerSearchOpen(false)
                        setCustomerSuggestions([])
                      }} role="option" aria-selected={selectedCustomer?.id === client.id}>{String(client.name)}</button>
                    </li>
                  ))}
                </ul>
              )}
            </span>
            <small className="sales-customer-status" role="status" aria-live="polite">
              {customerSearchLoading
                ? 'Recherche des clients…'
                : customerSearchError
                  ? 'Recherche indisponible ; le nom sera vérifié lors de la vente.'
                  : '\u00a0'}
            </small>
          </label>
          {saleType === 'Gros' && <div className="wholesale-note">Prix de gros non configuré — le prix de détail est utilisé.</div>}
          <div className={cart.length === 0 ? 'sales-cart-items sales-cart-items--empty' : 'sales-cart-items'}>
            {cart.map((article) => (
              <div className="sales-cart-item" key={article.id}>
                <div className="cart-item-heading"><strong>{article.name}</strong><button type="button" aria-label={`Retirer ${article.name}`} onClick={() => mettreAJourQuantite(article.id, -article.quantity)}><Trash2 /></button></div>
                <div className="cart-item-detail">
                  <div className="quantity-stepper">
                    <button type="button" aria-label={`Diminuer ${article.name}`} onClick={() => mettreAJourQuantite(article.id, -1)}><Minus /></button>
                    <span>{formaterQuantite(article.quantity)}</span>
                    <button type="button" aria-label={`Augmenter ${article.name}`} onClick={() => mettreAJourQuantite(article.id, 1)}><Plus /></button>
                  </div>
                  <span>{formaterArgent(article.price * article.quantity)}</span>
                </div>
              </div>
            ))}
            {cart.length === 0 && <div className="cart-empty"><ShoppingCart /><strong>Votre panier est vide</strong><span>Ajoutez des produits pour commencer.</span></div>}
          </div>
          <div className="sales-totals">
            <div><span>Sous-total</span><span>{formaterArgent(total)}</span></div>
            <div><span>Remise</span><span>0 Ar</span></div>
            <div className="sales-grand-total"><strong>Total à payer</strong><strong>{formaterArgent(total)}</strong></div>
          </div>
          <label className="sales-payment-field">
            <span>Mode de règlement</span>
            <select value={paymentMethod} onChange={(evenement) => setPaymentMethod(evenement.target.value)}>
              <option>Espèces</option><option>MVola</option><option>Orange Money</option><option>Airtel Money</option><option>Virement</option><option>Carte bancaire</option><option>Crédit</option>
            </select>
          </label>
          {paymentMethod === 'Espèces' && (
            <label className="sales-payment-field">
              <span>Montant reçu (Ar)</span>
              <input inputMode="numeric" min="0" type="number" value={amountReceived ?? (total > 0 ? String(total) : '')} onChange={(evenement) => setAmountReceived(evenement.target.value)} placeholder="Saisir le montant reçu" />
              {receivedAmount >= total && total > 0 && <small>Monnaie à rendre : {formaterArgent(receivedAmount - total)}</small>}
            </label>
          )}
          {paymentMethod === 'Crédit' && (
            <div className={`credit-check ${creditBloque ? 'credit-check--blocked' : ''}`}>
              <BadgeStatut status={creditBloque ? 'En retard' : 'À jour'} />
              <span>{creditBloque ? 'Crédit bloqué : retard ou plafond dépassé.' : `Plafond disponible : ${formaterArgent(creditLimit - creditSolde)}`}</span>
            </div>
          )}
          <Bouton className="sales-checkout-button" disabled={!peutEncaisser} icon={<Check />} onClick={encaisser}>
            {submitting ? 'Validation…' : 'Finaliser la vente'}
          </Bouton>
          <p className="sales-safe-note">Les prix affichés sont figés pour ce panier. La vente est conservée dans cette session.</p>
        </aside>
      </div>
      <button type="button" className="sales-mobile-cart-toggle" aria-expanded={mobileCartOpen} onClick={() => setMobileCartOpen((open) => !open)}>
        <ShoppingCart aria-hidden="true" /><span>{mobileCartOpen ? 'Masquer le panier' : `Panier · ${nombreArticlesPanier} article(s)`}</span><strong>{formaterArgent(total)}</strong><ArrowRight aria-hidden="true" />
      </button>
      {hasPermission(['Historique des ventes', 'Consulter les ventes']) && <section className="sales-recent">
        <div className="sales-recent-heading">
          <div><h2>{afficherToutesVentes ? 'Toutes les ventes' : 'Ventes récentes'}</h2><p>Factures enregistrées dans la base de données.</p></div>
          <div className="sales-history-actions">
            <button type="button" disabled={refreshingSales} onClick={() => void actualiserVentes()}>
              <RefreshCw aria-hidden="true" size={14} /> {refreshingSales ? 'Actualisation…' : 'Actualiser'}
            </button>
            {salesRecentes.length > 10 && (
              <button type="button" onClick={() => setAfficherToutesVentes((afficher) => !afficher)}>
                {afficherToutesVentes ? 'Réduire la liste' : `Voir toutes les ventes (${salesRecentes.length})`}
              </button>
            )}
            <Link to="/receivables">Voir les créances <ArrowRight /></Link>
          </div>
        </div>
        <div className="sales-recent-list">
          {salesLoadState === 'loading' && salesRecentes.length === 0 && <p className="sales-history-empty" role="status">Chargement des ventes récentes…</p>}
          {salesLoadState === 'error' && salesRecentes.length === 0 && <p className="sales-history-empty" role="alert">Impossible de charger les ventes. Utilisez « Actualiser » pour réessayer.</p>}
          {(afficherToutesVentes ? salesRecentes : salesRecentes.slice(0, 10)).map((vente) => {
            const dateLabel = formaterDateEtHeure(String(vente.date ?? ''))
            return <div className="sales-recent-item" key={String(vente.databaseId ?? vente.id)}>
              <button type="button" className="sales-recent-item-main" aria-label={`Afficher le d\u00e9tail de la vente ${String(vente.id)}`} disabled={!hasPermission('D\u00e9tails d\u2019une vente')} onClick={() => setReceipt(vente)}>
                <strong>{String(vente.id)}</strong><span>{String(vente.customer)}</span><span className="sales-recent-date">{dateLabel ? <><span>{dateLabel.date}</span><small>{dateLabel.heure}</small></> : 'Date non renseignée'}</span><span>{String(vente.method || 'Mode non renseign\u00e9')}</span><span>{formaterArgent(Number(vente.total))}</span><BadgeStatut status={String(vente.status)} />
              </button>
              {hasPermission('Annuler une vente') && vente.status !== 'Annul\u00e9e' && <button type="button" className="sales-cancel-action" onClick={() => void annulerVente(vente)}>Annuler</button>}
            </div>
          })}
          {salesLoadState === 'ready' && salesRecentes.length === 0 && <p className="sales-history-empty">{'Aucune vente r\u00e9cente.'}</p>}
        </div>
      </section>}
      {receipt && (
        <FenetreModale title="Détail de la vente" description={`${String(receipt.id)} · Reçu de vente au format 80 mm.`} onClose={() => setReceipt(null)} className="receipt-modal">
          <div className="receipt-preview"><ContenuRecu vente={receipt} articles={receiptArticles} caissier={String(currentAccount.name ?? '')} companyName={companyName} /></div>
          <div className="receipt-print" ref={receiptPrintRef} aria-hidden="true"><ContenuRecu vente={receipt} articles={receiptArticles} caissier={String(currentAccount.name ?? '')} companyName={companyName} /></div>
          <div className="form-actions"><Bouton variant="secondary" onClick={() => setReceipt(null)}>Fermer</Bouton><Bouton icon={<Printer />} onClick={imprimerRecu}>Imprimer le reçu (80 mm)</Bouton></div>
        </FenetreModale>
      )}
    </div>
  )
}
