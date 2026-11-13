import { useMemo, useState, type FormEvent } from 'react'
import { ArrowDownLeft, ArrowLeftRight, Boxes, ClipboardCheck, Package, Plus } from 'lucide-react'
import Bouton from '../../composants/commun/Bouton'
import TableauDonnees from '../../composants/commun/TableauDonnees'
import FenetreModale from '../../composants/commun/FenetreModale'
import TitrePage from '../../composants/commun/TitrePage'
import CarteStatistique from '../../composants/commun/CarteStatistique'
import { useApp } from '../../contextes/utiliserApplication'
import { DEPOT_CENTRAL, TOUS_MAGASINS } from '../../donnees/donneesDemo'
import type { EnregistrementDemo } from '../../types'
import './Stock.css'

type ModeDialogue = 'movement' | 'inventory' | 'transfer'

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
  const { resources, activeStore, currentAccount, isOwner, hasPermission, addRecord, updateRecord, adjustStoreProductStock, notify } = useApp()
  const [dialog, setDialog] = useState<ModeDialogue | null>(null)
  const [productId, setProductId] = useState(() => String(resources.products[0]?.id ?? ''))
  const [movementType, setMovementType] = useState('Entrée')
  const [quantity, setQuantity] = useState('')
  const [reason, setReason] = useState('')
  const [destination, setDestination] = useState('')
  const [countedQuantity, setCountedQuantity] = useState('')
  const [search, setSearch] = useState('')
  const produit = resources.products.find((article) => article.id === productId)
  const compteDifference = Number(countedQuantity) - Number(produit?.stock ?? 0)
  const peutRecevoir = isOwner || hasPermission('Réceptions et mouvements de stock')
  const peutAjuster = isOwner || hasPermission('Ajuster le stock et valider les inventaires')
  const attribueMagasinIds = String(currentAccount.storeIds ?? '').split(',').filter(Boolean)
  const transfertDestinations = resources.stores.filter((magasin) => (
    magasin.status === 'Actif' &&
    magasin.name !== activeStore &&
    (isOwner || activeStore === DEPOT_CENTRAL || attribueMagasinIds.includes(magasin.id))
  ))
  const selectionneDestination = transfertDestinations.some((magasin) => magasin.name === destination)
    ? destination
    : String(transfertDestinations[0]?.name ?? '')

  const visibleMovements = useMemo(() => resources.stock.filter((article) => {
    const matchesMagasin = activeStore === TOUS_MAGASINS || article.store === activeStore || article.destination === activeStore
    const matchesRechercher = Object.values(article).some((valeur) => String(valeur).toLocaleLowerCase('fr').includes(search.toLocaleLowerCase('fr')))
    return matchesMagasin && matchesRechercher
  }), [resources.stock, activeStore, search])

  const enAttenteTransfers = resources.stock.filter((article) => (
    article.type === 'Transfert' &&
    article.status === 'En transit' &&
    article.destination === activeStore &&
    article.store === activeStore
  ))
  const basStock = resources.products.filter((article) => article.status === 'Stock bas' || article.status === 'Rupture').length

  function enregistrementMouvement(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault()
    const estAdjustment = movementType !== 'Entrée'
    if ((estAdjustment && !peutAjuster) || (!estAdjustment && !peutRecevoir)) {
      notify('Permission insuffisante', 'Votre compte ne peut pas enregistrer ce type de mouvement.', 'error')
      return
    }
    if (!activeStore || activeStore === TOUS_MAGASINS) {
      notify('Magasin requis', 'Sélectionnez un magasin précis avant de modifier son stock.', 'error')
      return
    }
    if (!produit || !reason.trim() || !Number.isInteger(Number(quantity)) || Number(quantity) <= 0) {
      notify('Données de mouvement invalides', 'Choisissez un produit, une quantité entière positive et indiquez un motif.', 'error')
      return
    }
    const estSortie = ['Sortie', 'Casse', 'Péremption'].includes(movementType)
    const delta = estSortie ? -Number(quantity) : Number(quantity)
    const suivantStock = Number(produit.stock) + delta
    if (suivantStock < 0) {
      notify('Stock insuffisant', `Le mouvement ferait passer le stock sous zéro (${produit.stock} disponible(s)).`, 'error')
      return
    }
    if (movementType === 'Ajustement' && !window.confirm(`Confirmer l’ajustement de ${produit.name} ? Écart : ${delta > 0 ? '+' : ''}${delta}.`)) return

    updateRecord('products', { ...produit, stock: suivantStock, status: suivantStock === 0 ? 'Rupture' : suivantStock <= 12 ? 'Stock bas' : 'Actif' })
    addRecord('stock', {
      id: `MVT-${String(resources.stock.length + 1).padStart(3, '0')}`,
      product: String(produit.name),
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
    notify('Mouvement enregistré', 'La quantité modifiée reste dans cette session et ne met pas à jour le serveur.', 'success')
  }

  function enregistrementInventaire(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault()
    if (!peutAjuster) {
      notify('Permission insuffisante', 'La validation des inventaires est réservée aux comptes autorisés.', 'error')
      return
    }
    if (!activeStore || activeStore === TOUS_MAGASINS) {
      notify('Magasin requis', 'Sélectionnez un magasin précis avant de compter son stock.', 'error')
      return
    }
    if (!produit || !reason.trim() || !Number.isInteger(Number(countedQuantity)) || Number(countedQuantity) < 0) {
      notify('Comptage invalide', 'Saisissez un comptage entier positif ou nul et un motif.', 'error')
      return
    }
    if (compteDifference !== 0 && !window.confirm(`Valider l’écart d’inventaire de ${compteDifference > 0 ? '+' : ''}${compteDifference} ${String(produit.unit)} ?`)) return
    if (compteDifference !== 0) {
      updateRecord('products', { ...produit, stock: Number(countedQuantity), status: Number(countedQuantity) === 0 ? 'Rupture' : Number(countedQuantity) <= 12 ? 'Stock bas' : 'Actif' })
      addRecord('stock', {
        id: `INV-${String(resources.stock.length + 1).padStart(3, '0')}`,
        product: String(produit.name),
        type: 'Inventaire',
        quantity: compteDifference,
        store: activeStore === 'Tous les magasins' ? 'Magasin Analakely' : activeStore,
        reason: reason.trim(),
        date: new Intl.DateTimeFormat('fr-FR').format(new Date()),
        status: 'Validé',
      })
    }
    setDialog(null)
    setReason('')
    setCountedQuantity('')
    notify('Comptage terminé', compteDifference === 0 ? 'Aucun écart constaté.' : `Écart de ${compteDifference > 0 ? '+' : ''}${compteDifference} enregistré.`, 'success')
  }

  function expedierTransfert(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault()
    if (!peutRecevoir) {
      notify('Permission insuffisante', 'Votre compte ne peut pas créer de transfert de stock.', 'error')
      return
    }
    if (!activeStore || activeStore === TOUS_MAGASINS) {
      notify('Magasin requis', 'Sélectionnez le magasin de départ avant de créer un transfert.', 'error')
      return
    }
    if (!produit || !Number.isInteger(Number(quantity)) || Number(quantity) <= 0 || !reason.trim()) {
      notify('Transfert invalide', 'Choisissez un produit, une quantité entière et un motif.', 'error')
      return
    }
    if (Number(quantity) > Number(produit.stock)) {
      notify('Stock insuffisant', `Quantité disponible dans ${activeStore} : ${produit.stock}.`, 'error')
      return
    }
    if (selectionneDestination === activeStore) {
      notify('Magasin destinataire invalide', 'Choisissez une destination différente du magasin de départ.', 'error')
      return
    }
    if (!transfertDestinations.some((magasin) => magasin.name === selectionneDestination)) {
      notify('Magasin destinataire non attribué', 'Le compte doit être affecté au magasin de destination pour y transférer du stock.', 'error')
      return
    }
    updateRecord('products', { ...produit, stock: Number(produit.stock) - Number(quantity), status: Number(produit.stock) - Number(quantity) === 0 ? 'Rupture' : Number(produit.stock) - Number(quantity) <= 12 ? 'Stock bas' : 'Actif' })
    const transfertIdentifiant = `TRF-${String(resources.stock.length + 1).padStart(3, '0')}`
    const date = new Intl.DateTimeFormat('fr-FR').format(new Date())
    addRecord('stock', {
      id: transfertIdentifiant,
      product: String(produit.name),
      productCode: String(produit.code),
      type: 'Transfert',
      quantity: -Number(quantity),
      store: activeStore === 'Tous les magasins' ? 'Magasin Analakely' : activeStore,
      destination: selectionneDestination,
      reason: reason.trim(),
      date,
      status: 'En transit',
    })
    addRecord('stock', {
      id: `${transfertIdentifiant}-RECEPTION`,
      sourceMovementId: transfertIdentifiant,
      product: String(produit.name),
      productCode: String(produit.code),
      type: 'Transfert',
      quantity: Number(quantity),
      store: selectionneDestination,
      source: activeStore,
      destination: selectionneDestination,
      reason: reason.trim(),
      date,
      status: 'En transit',
    })
    setDialog(null)
    setQuantity('')
    setReason('')
    notify('Transfert expédié', 'Le mouvement est en transit. La réception doit être confirmée à destination.', 'success')
  }

  function confirmerTransfert(transfert: EnregistrementDemo) {
    if (!peutRecevoir || String(transfert.destination) !== activeStore) {
      notify('Réception non autorisée', 'Seul un utilisateur autorisé et affecté au magasin de destination peut confirmer ce transfert.', 'error')
      return
    }
    const destinationMagasin = String(transfert.destination ?? '')
    const received = adjustStoreProductStock(destinationMagasin, String(transfert.productCode ?? ''), Number(transfert.quantity))
    if (!received) {
      notify('Réception impossible', 'Le produit correspondant n’existe pas dans le magasin de destination.', 'error')
      return
    }
    updateRecord('stock', { ...transfert, status: 'Réceptionné' })
    const sourceMouvementIdentifiant = String(transfert.sourceMovementId ?? '')
    if (sourceMouvementIdentifiant) updateRecord('stock', {
      ...transfert,
      id: sourceMouvementIdentifiant,
      store: String(transfert.source ?? ''),
      quantity: -Number(transfert.quantity),
      status: 'Réceptionné',
    })
    addRecord('stock', {
      id: `${transfert.id}-RECU`,
      product: String(transfert.product),
      type: 'Réception transfert',
      quantity: Number(transfert.quantity),
      store: String(transfert.destination ?? ''),
      source: String(transfert.store),
      date: new Intl.DateTimeFormat('fr-FR').format(new Date()),
      status: 'Validé',
    })
    notify('Réception confirmée', `Le stock de ${destinationMagasin} a été actualisé dans cette session.`, 'success')
  }

  function afficherDialog(mode: ModeDialogue) {
    setDialog(mode)
    setProductId(String(resources.products[0]?.id ?? ''))
    setQuantity('')
    setReason('')
  }

  return (
    <div className="stock-page">
      <TitrePage eyebrow="Inventaires & mouvements" title="Gestion des stocks" description="Contrôlez les quantités, les écarts et les transferts de marchandises." actions={<Bouton icon={<Plus />} disabled={!activeStore || activeStore === TOUS_MAGASINS || (!peutRecevoir && !peutAjuster)} onClick={() => afficherDialog('movement')}>Nouveau mouvement</Bouton>} />
      <section className="stats-grid stock-stats">
        <CarteStatistique label="Références suivies" value={String(resources.products.length)} detail="Produits suivis" icon={Package} tone="blue" />
        <CarteStatistique label="Stock bas ou en rupture" value={String(basStock)} detail="À réapprovisionner" icon={ArrowDownLeft} tone="amber" />
        <CarteStatistique label="Mouvements affichés" value={String(visibleMovements.length)} detail="Historique local" icon={Boxes} tone="sky" />
        <CarteStatistique label="Transferts en transit" value={String(enAttenteTransfers.length)} detail="Réception à confirmer" icon={ArrowLeftRight} tone="green" />
      </section>
      <div className="stock-actions">
        <Bouton variant="secondary" icon={<ClipboardCheck />} disabled={!activeStore || activeStore === TOUS_MAGASINS || !peutAjuster} onClick={() => afficherDialog('inventory')}>Lancer un inventaire</Bouton>
        <Bouton variant="secondary" icon={<ArrowLeftRight />} disabled={!activeStore || activeStore === TOUS_MAGASINS || !peutRecevoir || transfertDestinations.length === 0} onClick={() => afficherDialog('transfer')}>Transférer du stock</Bouton>
      </div>
      {activeStore === TOUS_MAGASINS && <p className="stock-api-note">Sélectionnez un magasin précis pour créer un mouvement, un inventaire ou un transfert.</p>}
      {enAttenteTransfers.length > 0 && (
        <section className="transfer-inbox">
          <div><strong>Transferts en attente de réception</strong><span>Confirmez l’arrivée physique des marchandises.</span></div>
          {enAttenteTransfers.map((transfert) => <div className="transfer-inbox-row" key={transfert.id}>
            <span><b>{String(transfert.product)}</b><small>{String(transfert.quantity)} article(s) · {String(transfert.store)} → {String(transfert.destination)}</small></span>
            <Bouton size="small" disabled={activeStore === TOUS_MAGASINS} onClick={() => confirmerTransfert(transfert)}>Confirmer réception</Bouton>
          </div>)}
        </section>
      )}
      <div className="stock-filter"><label className="search-field"><span className="sr-only">Rechercher un mouvement</span><input value={search} onChange={(evenement) => setSearch(evenement.target.value)} placeholder="Rechercher un produit, un type ou un magasin…" /></label><span>{visibleMovements.length} mouvement(s)</span></div>
      <TableauDonnees columns={columns} rows={visibleMovements} />
      {dialog === 'movement' && <FenetreModale title="Enregistrer un mouvement" description="Chaque entrée ou sortie locale exige un motif et ne peut pas créer de stock négatif." onClose={() => setDialog(null)}>
        <form className="form-grid" onSubmit={enregistrementMouvement}>
          <label className="form-field form-field--full"><span>Produit *</span><select value={productId} onChange={(evenement) => setProductId(evenement.target.value)}>{resources.products.map((article) => <option value={article.id} key={article.id}>{String(article.name)} · {article.stock} {String(article.unit)}</option>)}</select></label>
          <label className="form-field"><span>Type *</span><select value={movementType} onChange={(evenement) => setMovementType(evenement.target.value)}>{peutRecevoir && <option>Entrée</option>}{peutAjuster && <><option>Sortie</option><option>Casse</option><option>Péremption</option><option>Ajustement</option></>}</select></label>
          <label className="form-field"><span>Quantité *</span><input type="number" step="1" min="1" required value={quantity} onChange={(evenement) => setQuantity(evenement.target.value)} /></label>
          <label className="form-field form-field--full"><span>Motif *</span><input required value={reason} onChange={(evenement) => setReason(evenement.target.value)} /></label>
          <div className="form-actions"><Bouton type="button" variant="secondary" onClick={() => setDialog(null)}>Annuler</Bouton><Bouton type="submit">Enregistrer le mouvement</Bouton></div>
        </form>
      </FenetreModale>}
      {dialog === 'inventory' && <FenetreModale title="Compter le stock" description="L’écart n’est appliqué qu’après confirmation. Exemple local, sans validation serveur." onClose={() => setDialog(null)}>
        <form className="form-grid" onSubmit={enregistrementInventaire}>
          <label className="form-field form-field--full"><span>Produit *</span><select value={productId} onChange={(evenement) => setProductId(evenement.target.value)}>{resources.products.map((article) => <option value={article.id} key={article.id}>{String(article.name)} · système : {article.stock} {String(article.unit)}</option>)}</select></label>
          <label className="form-field form-field--full"><span>Quantité comptée *</span><input type="number" min="0" step="1" required value={countedQuantity} onChange={(evenement) => setCountedQuantity(evenement.target.value)} /></label>
          <label className="form-field form-field--full"><span>Motif / référence d’inventaire *</span><input required value={reason} onChange={(evenement) => setReason(evenement.target.value)} /></label>
          <div className={`inventory-difference ${compteDifference === 0 ? '' : 'inventory-difference--changed'}`}>Écart calculé : {compteDifference > 0 ? '+' : ''}{compteDifference || 0} {String(produit?.unit ?? 'unité')}{compteDifference !== 0 && ' · la confirmation est requise'}</div>
          <div className="form-actions"><Bouton type="button" variant="secondary" onClick={() => setDialog(null)}>Annuler</Bouton><Bouton type="submit">Valider le comptage</Bouton></div>
        </form>
      </FenetreModale>}
      {dialog === 'transfer' && <FenetreModale title="Transfert entre magasins" description="Le transfert reste en transit jusqu’à confirmation de réception à destination." onClose={() => setDialog(null)}>
        <form className="form-grid" onSubmit={expedierTransfert}>
          <label className="form-field form-field--full"><span>Produit *</span><select value={productId} onChange={(evenement) => setProductId(evenement.target.value)}>{resources.products.map((article) => <option value={article.id} key={article.id}>{String(article.name)} · {article.stock} {String(article.unit)} disponibles</option>)}</select></label>
          <label className="form-field"><span>Magasin de départ</span><input value={activeStore === TOUS_MAGASINS ? '—' : activeStore} readOnly /></label>
          <label className="form-field"><span>Magasin destinataire *</span><select value={selectionneDestination} onChange={(evenement) => setDestination(evenement.target.value)}>{transfertDestinations.map((magasin) => <option key={magasin.id}>{String(magasin.name)}</option>)}</select></label>
          <label className="form-field"><span>Quantité expédiée *</span><input type="number" min="1" step="1" required value={quantity} onChange={(evenement) => setQuantity(evenement.target.value)} /></label>
          <label className="form-field"><span>Motif *</span><input required value={reason} onChange={(evenement) => setReason(evenement.target.value)} /></label>
          <div className="stock-api-note form-field--full">Les modifications sont conservées dans cette session et ne sont pas envoyées au serveur.</div>
          <div className="form-actions"><Bouton type="button" variant="secondary" onClick={() => setDialog(null)}>Annuler</Bouton><Bouton type="submit">Expédier le transfert</Bouton></div>
        </form>
      </FenetreModale>}
    </div>
  )
}
