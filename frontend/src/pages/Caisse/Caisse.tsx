import { useState, type FormEvent } from 'react'
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, Banknote, Calculator, CalendarDays, CheckCircle2, Clock3, CreditCard, Landmark, ReceiptText, Smartphone, Wallet, WalletCards } from 'lucide-react'
import Bouton from '../../composants/commun/Bouton'
import FenetreModale from '../../composants/commun/FenetreModale'
import CarteStatistique from '../../composants/commun/CarteStatistique'
import BadgeStatut from '../../composants/commun/BadgeStatut'
import { useApp } from '../../contextes/utiliserApplication'
import { formaterArgent } from '../../utilitaires/formatage'
import './Caisse.css'

export default function Caisse() {
  const { cashSessionOpen, cashOpeningAmount, cashMovements, resources, startCashSession, closeCashSession, addCashMovement, activeStore, notify } = useApp()
  const [dialog, setDialog] = useState<'open' | 'close' | 'movement' | null>(null)
  const [paymentPeriod, setPaymentPeriod] = useState('Aujourd’hui')
  const [openingAmount, setOpeningAmount] = useState('')
  const [countedAmount, setCountedAmount] = useState('')
  const [movementType, setMovementType] = useState<'Entrée' | 'Sortie'>('Entrée')
  const [movementAmount, setMovementAmount] = useState('')
  const [movementReason, setMovementReason] = useState('')
  const caisseVentes = resources.sales
    .filter((vente) => vente.method === 'Espèces')
    .reduce((total, vente) => total + Number(vente.total), 0)
  const debutJour = new Date()
  debutJour.setHours(0, 0, 0, 0)
  const debutPeriode = new Date(debutJour)
  if (paymentPeriod === '7 derniers jours') debutPeriode.setDate(debutPeriode.getDate() - 6)
  if (paymentPeriod === '30 derniers jours') debutPeriode.setDate(debutPeriode.getDate() - 29)
  const paiementFiltre = resources.payments.filter((paiement) => {
    if (paymentPeriod === 'Toutes les dates') return true
    const dateTexte = String(paiement.date ?? '')
    const formatDate = dateTexte.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
    const dateIso = dateTexte.match(/^(\d{4})-(\d{2})-(\d{2})/)
    const datePaiement = formatDate
      ? new Date(Number(formatDate[3]), Number(formatDate[2]) - 1, Number(formatDate[1]))
      : dateIso
        ? new Date(Number(dateIso[1]), Number(dateIso[2]) - 1, Number(dateIso[3]))
        : null
    if (!datePaiement || Number.isNaN(datePaiement.getTime())) return false
    datePaiement.setHours(0, 0, 0, 0)
    return datePaiement >= debutPeriode && datePaiement <= debutJour
  })
  const paiementTotals = paiementFiltre.reduce((totals, paiement) => {
    const methode = String(paiement.method)
    if (methode === 'Espèces') totals.cash += Number(paiement.amount)
    else if (['MVola', 'Orange Money', 'Airtel Money'].includes(methode)) totals.mobile += Number(paiement.amount)
    else if (['Virement', 'Chèque', 'Carte bancaire'].includes(methode)) totals.bank += Number(paiement.amount)
    else totals.other += Number(paiement.amount)
    return totals
  }, { cash: 0, mobile: 0, bank: 0, other: 0 })
  const paiementTotal = paiementTotals.cash + paiementTotals.mobile + paiementTotals.bank + paiementTotals.other
  const paiementMethods = [
    { label: 'Espèces', amount: paiementTotals.cash, tone: 'cash', icon: Banknote },
    { label: 'Mobile Money', amount: paiementTotals.mobile, tone: 'mobile', icon: Smartphone },
    { label: 'Banque', amount: paiementTotals.bank, tone: 'bank', icon: Landmark },
    { label: 'Autres moyens', amount: paiementTotals.other, tone: 'other', icon: CreditCard },
  ]
  const mouvementsNets = cashMovements.reduce((total, article) => total + (article.type === 'Entrée' ? article.amount : -article.amount), 0)
  const expectedCaisse = cashOpeningAmount + caisseVentes + cashMovements.reduce((total, article) => total + (article.type === 'Entrée' ? article.amount : -article.amount), 0)
  const soldeCaisse = cashSessionOpen ? cashOpeningAmount + mouvementsNets : 0

  function ouvrirSession(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault()
    if (!activeStore || activeStore === 'Tous les magasins') {
      notify('Magasin requis', 'Sélectionnez un magasin précis avant d’ouvrir une caisse.', 'error')
      return
    }
    const montant = Number(openingAmount)
    if (!Number.isFinite(montant) || montant < 0) return
    startCashSession(montant)
    setDialog(null)
    setOpeningAmount('')
    notify('Caisse ouverte', `Fond initial de ${formaterArgent(montant)}.`, 'success')
  }

  function fermerSession(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault()
    const counted = Number(countedAmount)
    if (!Number.isFinite(counted) || counted < 0) return
    const difference = counted - expectedCaisse
    closeCashSession(counted, expectedCaisse)
    setDialog(null)
    setCountedAmount('')
    notify('Caisse clôturée', `Écart constaté : ${formaterArgent(difference)}. La clôture a été enregistrée.`, difference === 0 ? 'success' : 'info')
  }

  function ajouterMouvement(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault()
    const montant = Number(movementAmount)
    if (!movementReason.trim() || !Number.isFinite(montant) || montant <= 0) return
    addCashMovement({
      id: `MVT-${Date.now()}`,
      type: movementType,
      amount: montant,
      reason: movementReason.trim(),
      time: new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(new Date()),
    })
    setDialog(null)
    setMovementAmount('')
    setMovementReason('')
    notify('Mouvement de caisse enregistré', `${movementType} de ${formaterArgent(montant)}.`, 'success')
  }

  return (
    <div className="cash-page">
      <header className="cash-hero">
        <div className="cash-hero-copy">
          <span className="cash-hero-kicker">Caisse</span>
          <h1>Gestion de la caisse</h1>
          <p>Suivez vos sessions de caisse et consultez les clôtures — {activeStore}.</p>
        </div>
        <div className="cash-hero-visual" aria-hidden="true">
          <div className="cash-register-shell">
            <div className="cash-register-screen" />
            <div className="cash-register-keypad" />
            <div className="cash-register-body" />
            <div className="cash-register-button" />
          </div>
          <div className="cash-report-chip"><ReceiptText /> Historique des rapports</div>
          <div className="cash-plant" />
        </div>
      </header>
      <section className="stats-grid cash-stats">
        <CarteStatistique label="Solde de caisse" value={formaterArgent(soldeCaisse)} detail={cashSessionOpen ? 'Fond initial et mouvements nets' : 'Aucune session en cours'} icon={Wallet} tone="blue" />
        <CarteStatistique label="Total de caisse" value={formaterArgent(caisseVentes)} detail="Ventes réglées en espèces" icon={Banknote} tone="green" />
        <CarteStatistique label="Soldes théoriques" value={cashSessionOpen ? formaterArgent(expectedCaisse) : '—'} detail="Fond, ventes espèces et mouvements" icon={Calculator} tone="sky" />
        <CarteStatistique label="Écart de clôture" value={cashSessionOpen ? 'À calculer' : '—'} detail={cashSessionOpen ? 'Calculé au comptage de fermeture' : 'Disponible à la clôture'} icon={AlertTriangle} tone="amber" />
      </section>
      <section className="cash-workspace">
        <article className="cash-panel">
          <div className="cash-panel-heading"><div className="cash-heading-title"><span className="cash-heading-icon"><WalletCards aria-hidden="true" /></span><span><h2>Session de caisse</h2><p>Suivi de l’ouverture, des espèces et de la clôture</p></span></div>{cashSessionOpen ? <span className="cash-session-badge"><i /> Ouverte</span> : <BadgeStatut status="Inactif" />}</div>
          {cashSessionOpen ? (
            <>
              <div className="cash-session-open-state">
                <span className="cash-open-illustration"><WalletCards aria-hidden="true" /><CheckCircle2 aria-hidden="true" /></span>
                <div><strong>Session en cours</strong><p>Les opérations espèces de {activeStore} sont comptabilisées dans cette session.</p></div>
              </div>
              <div className="cash-session-info">
                <div><span><Clock3 />Ouverture</span><strong>Aujourd’hui · session active</strong></div>
                <div><span><Banknote />Fond initial</span><strong>{formaterArgent(cashOpeningAmount)}</strong></div>
                <div><span><ArrowUpRight />Espèces théoriques</span><strong>{formaterArgent(expectedCaisse)}</strong></div>
              </div>
              <div className="cash-session-actions">
                <Bouton variant="secondary" icon={<ArrowDownLeft />} onClick={() => setDialog('movement')}>Entrée / sortie</Bouton>
                <Bouton onClick={() => setDialog('close')}>Clôturer la caisse</Bouton>
              </div>
            </>
          ) : (
            <div className="cash-closed-state">
              <span className="cash-closed-illustration"><WalletCards aria-hidden="true" /><i><CheckCircle2 aria-hidden="true" /></i></span><strong>Aucune session courante</strong><p>Ouvrez une session pour commencer à vendre au magasin.</p>
              <Bouton disabled={!activeStore || activeStore === 'Tous les magasins'} onClick={() => setDialog('open')}>Ouvrir la caisse</Bouton>
              {activeStore === 'Tous les magasins' && <p>Sélectionnez un magasin précis pour ouvrir sa caisse.</p>}
            </div>
          )}
        </article>
        <article className="cash-panel cash-method-panel">
          <div className="cash-panel-heading">
            <div className="cash-heading-title"><span className="cash-heading-icon"><ReceiptText aria-hidden="true" /></span><span><h2>Encaissements du jour</h2><p>Répartition par mode de paiement</p></span></div>
            <label className="cash-period-select"><CalendarDays aria-hidden="true" /><span className="sr-only">Période des paiements</span><select value={paymentPeriod} onChange={(event) => setPaymentPeriod(event.target.value)}><option>Aujourd’hui</option><option>7 derniers jours</option><option>30 derniers jours</option><option>Toutes les dates</option></select></label>
          </div>
          {paiementMethods.map((methode) => (
            <div className="cash-method-row" key={methode.label}>
              <span className={`cash-method-label cash-method-label--${methode.tone}`}><methode.icon aria-hidden="true" />{methode.label}</span>
              <strong>{formaterArgent(methode.amount)}</strong>
            </div>
          ))}
          <div className="cash-method-total"><span><Calculator aria-hidden="true" /> Total encaissé</span><strong>{formaterArgent(paiementTotal)}</strong></div>
          <p className="cash-method-note">{paymentPeriod === 'Aujourd’hui' ? 'Paiements enregistrés aujourd’hui.' : `Paiements enregistrés : ${paymentPeriod.toLocaleLowerCase('fr')}.`}</p>
        </article>
      </section>
      <section className="cash-panel cash-movements">
        <div className="cash-panel-heading"><div className="cash-heading-title"><span className="cash-heading-icon"><ArrowUpRight aria-hidden="true" /></span><span><h2>Mouvements de caisse</h2><p>Opérations ajoutées dans cette session</p></span></div></div>
        <div className="cash-movement-head"><span>HEURE</span><span>MOUVEMENT</span><span>MOTIF</span><span>MONTANT</span><span>STATUT</span></div>
        {cashMovements.length === 0 ? <div className="cash-empty">Aucune entrée ou sortie manuelle pour cette session.</div> : cashMovements.map((mouvement) => (
          <div className="cash-movement-row" key={mouvement.id}>
            <span>{mouvement.time}</span><span className={mouvement.type === 'Entrée' ? 'cash-in' : 'cash-out'}>{mouvement.type === 'Entrée' ? <ArrowDownLeft /> : <ArrowUpRight />}{mouvement.type}</span><span>{mouvement.reason}</span><strong>{mouvement.type === 'Entrée' ? '+' : '−'}{formaterArgent(mouvement.amount)}</strong><BadgeStatut status="Validé" />
          </div>
        ))}
      </section>
      {dialog === 'open' && <FenetreModale title="Ouvrir la caisse" description="Le fond initial est conservé dans cette session." onClose={() => setDialog(null)}>
        <form className="form-grid cash-form" onSubmit={ouvrirSession}><label className="form-field form-field--full"><span>Fond de caisse initial (Ar) *</span><input type="number" min="0" required value={openingAmount} onChange={(evenement) => setOpeningAmount(evenement.target.value)} autoFocus /></label><div className="form-actions"><Bouton variant="secondary" type="button" onClick={() => setDialog(null)}>Annuler</Bouton><Bouton type="submit">Ouvrir la session</Bouton></div></form>
      </FenetreModale>}
      {dialog === 'close' && <FenetreModale title="Clôturer la caisse" description={`Espèces théoriquement attendues : ${formaterArgent(expectedCaisse)}.`} onClose={() => setDialog(null)}>
        <form className="form-grid cash-form" onSubmit={fermerSession}><label className="form-field form-field--full"><span>Espèces comptées (Ar) *</span><input type="number" min="0" required value={countedAmount} onChange={(evenement) => setCountedAmount(evenement.target.value)} autoFocus /></label>{countedAmount !== '' && <p className={`cash-difference ${Number(countedAmount) - expectedCaisse === 0 ? '' : 'cash-difference--warn'}`}>Écart estimé : {formaterArgent(Number(countedAmount) - expectedCaisse)}</p>}<div className="form-actions"><Bouton variant="secondary" type="button" onClick={() => setDialog(null)}>Annuler</Bouton><Bouton type="submit">Clôturer et calculer l’écart</Bouton></div></form>
      </FenetreModale>}
      {dialog === 'movement' && <FenetreModale title="Entrée ou sortie de caisse" description="Chaque mouvement exige un motif. Il reste dans cette session." onClose={() => setDialog(null)}>
        <form className="form-grid cash-form" onSubmit={ajouterMouvement}><label className="form-field"><span>Type *</span><select value={movementType} onChange={(evenement) => setMovementType(evenement.target.value as 'Entrée' | 'Sortie')}><option>Entrée</option><option>Sortie</option></select></label><label className="form-field"><span>Montant (Ar) *</span><input type="number" min="1" required value={movementAmount} onChange={(evenement) => setMovementAmount(evenement.target.value)} /></label><label className="form-field form-field--full"><span>Motif *</span><input required value={movementReason} onChange={(evenement) => setMovementReason(evenement.target.value)} placeholder="Ex. achat de fournitures" /></label><div className="form-actions"><Bouton variant="secondary" type="button" onClick={() => setDialog(null)}>Annuler</Bouton><Bouton type="submit">Enregistrer le mouvement</Bouton></div></form>
      </FenetreModale>}
    </div>
  )
}
