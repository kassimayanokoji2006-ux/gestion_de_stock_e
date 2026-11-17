import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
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
import { formaterArgent } from '../../utilitaires/formatage'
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
}

function lireArticlesVendus(valeur: unknown): ArticleVendu[] {
  if (typeof valeur !== 'string') return []
  try {
    const articles: unknown = JSON.parse(valeur)
    if (!Array.isArray(articles)) return []
    return articles.filter((article): article is ArticleVendu => (
      typeof article === 'object' &&
      article !== null &&
      'id' in article &&
      typeof article.id === 'string' &&
      'name' in article &&
      typeof article.name === 'string' &&
      'unit' in article &&
      typeof article.unit === 'string' &&
      'price' in article &&
      typeof article.price === 'number' &&
      'quantity' in article &&
      typeof article.quantity === 'number'
    ))
  } catch {
    return []
  }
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
  const { resources, activeStore, cashSessionOpen, notify, refreshData, refreshSalesData } = useApp()
  const [query, setQuery] = useState('')
  const [catalogView, setCatalogView] = useState<'search' | 'categories'>('search')
  const [selectedCategory, setSelectedCategory] = useState('Toutes les catégories')
  const [mobileCartOpen, setMobileCartOpen] = useState(false)
  const [savedCart] = useState(() => lireSavedCart(activeStore))
  const [cart, setCart] = useState<ArticlePanier[]>(savedCart.items)
  const [cartWarning, setCartWarning] = useState(savedCart.warning)
  const [customer, setCustomer] = useState('Client comptoir')
  const [saleType, setSaleType] = useState<'Détail' | 'Gros'>('Détail')
  const [paymentMethod, setPaymentMethod] = useState('Espèces')
  const [amountReceived, setAmountReceived] = useState('')
  const [receipt, setReceipt] = useState<EnregistrementDemo | null>(null)
  const [afficherToutesVentes, setAfficherToutesVentes] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [refreshingSales, setRefreshingSales] = useState(false)
  const encaisserVerrou = useRef(false)
  const storageAvertissementShown = useRef(false)
  const cartStorageCle = `stockmanager-cart:${encodeURIComponent(activeStore)}`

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
  const total = cart.reduce((sum, article) => sum + article.price * article.quantity, 0)
  const receiptArticles = receipt ? lireArticlesVendus(receipt.items) : []
  const customers = resources.customers
  const selectionneClient = customers.find((article) => article.name === customer)
  const creditSolde = Number(selectionneClient?.balance ?? 0)
  const creditLimit = Number(selectionneClient?.creditLimit ?? 0)
  const creditBloque = selectionneClient?.status === 'En retard' || creditLimit <= creditSolde || total > creditLimit - creditSolde
  const peutEncaisser = Boolean(activeStore) && activeStore !== TOUS_MAGASINS && cart.length > 0 && !submitting && (saleType === 'Gros' || cashSessionOpen) &&
    (paymentMethod !== 'Crédit' || !creditBloque)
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

  async function encaisser() {
    if (encaisserVerrou.current || !peutEncaisser) return
    if (activeStore === TOUS_MAGASINS) {
      notify('Magasin requis', 'Sélectionnez un magasin précis avant de valider la vente.', 'error')
      return
    }
    if (paymentMethod === 'Crédit' && (!selectionneClient || customer === 'Client comptoir' || creditBloque)) {
      notify('Crédit indisponible', 'Choisissez un client admissible disposant d’un plafond suffisant.', 'error')
      return
    }
    if (paymentMethod === 'Espèces' && Number(amountReceived) < total) {
      notify('Paiement incomplet', 'Le montant reçu doit couvrir le total de la vente.', 'error')
      return
    }

    async function actualiserVentes() {
      if (refreshingSales) return
      setRefreshingSales(true)
      try {
        await refreshSalesData()
      } finally {
        setRefreshingSales(false)
      }
    }

    encaisserVerrou.current = true
    setSubmitting(true)
    const magasin = resources.stores.find((entry) => entry.name === activeStore)
    if (!magasin) {
      notify('Magasin introuvable', 'Rechargez les données ou sélectionnez un magasin valide.', 'error')
      return
    }
    try {
      const { data } = await apiClient.post<Record<string, unknown>>('/sales/checkout/', {
        store: Number(magasin.id),
        customer: selectionneClient ? Number(selectionneClient.id) : null,
        sale_type: saleType === 'Gros' ? 'wholesale' : 'retail',
        method: mapPaymentMethod(paymentMethod),
        amount_received: Number(amountReceived || total),
        items: cart.map((article) => ({ product: Number(article.id), quantity: article.quantity })),
      })
      const vente: EnregistrementDemo = {
        id: String(data.sale_number ?? data.id),
        customer,
        total: Number(data.total_amount ?? total),
        date: String(data.sold_at ?? new Date().toISOString()),
        status: 'Payée',
        items: JSON.stringify(cart.map(({ id, name, unit, price, quantity }) => ({ id, name, unit, price, quantity }))),
      }
      await refreshData()
      setReceipt(vente)
      validerCart([])
      setAmountReceived('')
      notify('Vente enregistrée', `${vente.id} · ${formaterArgent(Number(vente.total))} · enregistrée dans la base de données.`, 'success')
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
      {!cashSessionOpen && saleType === 'Détail' && (
        <div className="cash-required-banner" role="status"><span>Une session de caisse doit être ouverte pour valider une vente au détail.</span><Link to="/cash">Ouvrir la caisse <ArrowRight /></Link></div>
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
                const premierMatchingClient = type === 'Gros'
                  ? customers.find((article) => article.type === 'Gros')
                  : customers.find((article) => article.type === 'Détail')
                setCustomer(premierMatchingClient ? String(premierMatchingClient.name) : 'Client comptoir')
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
                <span className="sales-product-info"><strong>{String(produit.name)}</strong><small>{String(produit.code)} <i /> Stock : {Number(produit.stock)} {String(produit.unit)}</small></span>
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
            <select value={customer} onChange={(evenement) => setCustomer(evenement.target.value)}>
              <option>Client comptoir</option>
              {customers.filter((article) => saleType === 'Détail' || article.type === 'Gros').map((article) => <option key={article.id}>{String(article.name)}</option>)}
            </select>
          </label>
          {saleType === 'Gros' && <div className="wholesale-note">Prix de gros non configuré — le prix de détail est utilisé.</div>}
          <div className={cart.length === 0 ? 'sales-cart-items sales-cart-items--empty' : 'sales-cart-items'}>
            {cart.map((article) => (
              <div className="sales-cart-item" key={article.id}>
                <div className="cart-item-heading"><strong>{article.name}</strong><button type="button" aria-label={`Retirer ${article.name}`} onClick={() => mettreAJourQuantite(article.id, -article.quantity)}><Trash2 /></button></div>
                <div className="cart-item-detail">
                  <div className="quantity-stepper">
                    <button type="button" aria-label={`Diminuer ${article.name}`} onClick={() => mettreAJourQuantite(article.id, -1)}><Minus /></button>
                    <span>{article.quantity}</span>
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
              <option>Espèces</option><option>MVola</option><option>Orange Money</option><option>Airtel Money</option><option>Virement</option><option>Crédit</option>
            </select>
          </label>
          {paymentMethod === 'Espèces' && (
            <label className="sales-payment-field">
              <span>Montant reçu (Ar)</span>
              <input inputMode="numeric" min="0" type="number" value={amountReceived} onChange={(evenement) => setAmountReceived(evenement.target.value)} placeholder="Saisir le montant reçu" />
              {Number(amountReceived) >= total && total > 0 && <small>Monnaie à rendre : {formaterArgent(Number(amountReceived) - total)}</small>}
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
      <section className="sales-recent">
        <div className="sales-recent-heading">
          <div><h2>{afficherToutesVentes ? 'Toutes les ventes' : 'Ventes récentes'}</h2><p>Factures et opérations créées dans cette session.</p></div>
          <div className="sales-history-actions">
            <button type="button" disabled={refreshingSales} onClick={() => void actualiserVentes()}>
              <RefreshCw aria-hidden="true" size={14} /> {refreshingSales ? 'Actualisation…' : 'Actualiser'}
            </button>
            {resources.sales.length > 4 && (
              <button type="button" onClick={() => setAfficherToutesVentes((afficher) => !afficher)}>
                {afficherToutesVentes ? 'Réduire la liste' : `Voir toutes les ventes (${resources.sales.length})`}
              </button>
            )}
            <Link to="/receivables">Voir les créances <ArrowRight /></Link>
          </div>
        </div>
        <div className="sales-recent-list">
          {(afficherToutesVentes ? resources.sales : resources.sales.slice(0, 4)).map((vente) => <button type="button" className="sales-recent-item" key={vente.id} aria-label={`Afficher le détail de la vente ${String(vente.id)}`} onClick={() => setReceipt(vente)}><strong>{String(vente.id)}</strong><span>{String(vente.customer)}</span><span>{formaterArgent(Number(vente.total))}</span><BadgeStatut status={String(vente.status)} /></button>)}
          {resources.sales.length === 0 && <p className="sales-history-empty">Aucune vente enregistrée pour le moment.</p>}
        </div>
      </section>
      {receipt && (
        <FenetreModale title="Détail de la vente" description={`${String(receipt.id)} · Aperçu non officiel.`} onClose={() => setReceipt(null)}>
          <div className="receipt-preview">
            <span>STOCKMANAGER</span><strong>Aperçu du reçu de vente</strong>
            <div><span>Facture</span><b>{String(receipt.id)}</b></div>
            <div><span>Client</span><b>{String(receipt.customer)}</b></div>
            <div><span>Date</span><b>{String(receipt.date ?? 'Non renseignée')}</b></div>
            <div><span>Magasin</span><b>{String(receipt.store ?? 'Non renseigné')}</b></div>
            <div><span>Mode de paiement</span><b>{String(receipt.method)}</b></div>
            <div><span>Statut</span><b>{String(receipt.status)}</b></div>
            <strong>Articles vendus</strong>
            {receiptArticles.length > 0 ? receiptArticles.map((article) => (
              <div className="receipt-item" key={article.id}>
                <span>{article.name} · {article.quantity} {article.unit} × {formaterArgent(article.price)}</span>
                <b>{formaterArgent(article.quantity * article.price)}</b>
              </div>
            )) : <p className="receipt-items-unavailable">Le détail des articles n’est pas disponible pour cette vente.</p>}
            <div className="receipt-total"><span>Total</span><strong>{formaterArgent(Number(receipt.total))}</strong></div>
            <p>Cet aperçu n’a pas valeur de justificatif comptable ou fiscal.</p>
          </div>
          <div className="receipt-print">
            <strong>STOCKMANAGER</strong>
            <span>APERÇU DU REÇU DE VENTE</span>
            <hr />
            <div>Facture : {String(receipt.id)}</div>
            <div>Client : {String(receipt.customer)}</div>
            <div>Date : {String(receipt.date ?? 'Non renseignée')}</div>
            <div>Magasin : {String(receipt.store ?? 'Non renseigné')}</div>
            <div>Mode : {String(receipt.method)}</div>
            <div>Statut : {String(receipt.status)}</div>
            <hr />
            {receiptArticles.map((article) => (
              <div key={article.id}>{article.name} · {article.quantity} {article.unit} × {formaterArgent(article.price)} = {formaterArgent(article.quantity * article.price)}</div>
            ))}
            {receiptArticles.length === 0 && <div>Détail des articles non disponible.</div>}
            <hr />
            <strong>Total : {formaterArgent(Number(receipt.total))}</strong>
            <p>Cet aperçu n’a pas valeur de justificatif comptable ou fiscal.</p>
          </div>
          <div className="form-actions"><Bouton variant="secondary" onClick={() => setReceipt(null)}>Fermer</Bouton><Bouton icon={<Printer />} onClick={() => window.print()}>Imprimer l’aperçu</Bouton></div>
        </FenetreModale>
      )}
    </div>
  )
}
