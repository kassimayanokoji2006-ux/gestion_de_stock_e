import { useState, type FormEvent } from 'react'
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, Banknote, Clock3, Printer, Wallet } from 'lucide-react'
import Bouton from '../../composants/commun/Bouton'
import TitrePage from '../../composants/commun/TitrePage'
import FenetreModale from '../../composants/commun/FenetreModale'
import CarteStatistique from '../../composants/commun/CarteStatistique'
import BadgeStatut from '../../composants/commun/BadgeStatut'
import { useApp } from '../../contextes/utiliserApplication'
import { formaterArgent } from '../../utilitaires/formatage'
import './Caisse.css'

export default function Caisse() {
  const { cashSessionOpen, cashOpeningAmount, cashMovements, resources, startCashSession, closeCashSession, addCashMovement, activeStore, notify } = useApp()
  const [dialog, setDialog] = useState<'open' | 'close' | 'movement' | null>(null)
  const [openingAmount, setOpeningAmount] = useState('')
  const [countedAmount, setCountedAmount] = useState('')
  const [movementType, setMovementType] = useState<'Entrée' | 'Sortie'>('Entrée')
  const [movementAmount, setMovementAmount] = useState('')
  const [movementReason, setMovementReason] = useState('')
  const caisseVentes = resources.sales
    .filter((vente) => vente.method === 'Espèces')
    .reduce((total, vente) => total + Number(vente.total), 0)
  const paiementTotals = resources.payments.reduce((totals, paiement) => {
    const methode = String(paiement.method)
    if (methode === 'Espèces') totals.cash += Number(paiement.amount)
    else if (['MVola', 'Orange Money', 'Airtel Money'].includes(methode)) totals.mobile += Number(paiement.amount)
    else totals.bank += Number(paiement.amount)
    return totals
  }, { cash: 0, mobile: 0, bank: 0 })
  const paiementTotal = paiementTotals.cash + paiementTotals.mobile + paiementTotals.bank
  const paiementMethods = [
    { label: 'Espèces', amount: paiementTotals.cash, tone: 'cash' },
    { label: 'Mobile money', amount: paiementTotals.mobile, tone: 'mobile' },
    { label: 'Banque', amount: paiementTotals.bank, tone: 'bank' },
  ]
  const expectedCaisse = cashOpeningAmount + caisseVentes + cashMovements.reduce((total, article) => total + (article.type === 'Entrée' ? article.amount : -article.amount), 0)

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
    notify('Caisse ouverte', `Fond initial de ${formaterArgent(montant)}. Cette session n’est pas enregistrée sur le serveur.`, 'success')
  }

  function fermerSession(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault()
    const counted = Number(countedAmount)
    if (!Number.isFinite(counted) || counted < 0) return
    const difference = counted - expectedCaisse
    closeCashSession()
    setDialog(null)
    setCountedAmount('')
    notify('Caisse clôturée', `Écart constaté : ${formaterArgent(difference)}. Résultat conservé dans cette session.`, difference === 0 ? 'success' : 'info')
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
    notify('Mouvement de caisse enregistré', `${movementType} de ${formaterArgent(montant)} conservée dans cette session uniquement.`, 'success')
  }

  return (
    <div className="cash-page">
      <TitrePage eyebrow="Espèces & écarts" title="Gestion de la caisse" description={`Suivez l’ouverture, les mouvements et la clôture — ${activeStore}.`} actions={<Bouton variant="secondary" icon={<Printer />} onClick={() => window.print()}>Imprimer le rapport</Bouton>} />
      <section className="stats-grid cash-stats">
        <CarteStatistique label="État de session" value={cashSessionOpen ? 'Ouverte' : 'Fermée'} detail={cashSessionOpen ? 'Ouverte par Rado R.' : 'Aucune session en cours'} icon={Wallet} tone={cashSessionOpen ? 'green' : 'blue'} />
        <CarteStatistique label="Fond de caisse" value={formaterArgent(cashOpeningAmount)} detail={cashSessionOpen ? 'Montant saisi à l’ouverture' : 'En attente d’ouverture'} icon={Banknote} tone="sky" />
        <CarteStatistique label="Solde théorique" value={cashSessionOpen ? formaterArgent(expectedCaisse) : '—'} detail="Inclut les ventes enregistrées dans la session" icon={ArrowUpRight} tone="green" />
        <CarteStatistique label="Écart de clôture" value="À calculer" detail="Sera calculé au comptage" icon={AlertTriangle} tone="amber" />
      </section>
      <section className="cash-workspace">
        <article className="cash-panel">
          <div className="cash-panel-heading"><div><h2>Session de caisse</h2><p>Cycle de travail de l’utilisateur</p></div><BadgeStatut status={cashSessionOpen ? 'Actif' : 'Inactif'} /></div>
          {cashSessionOpen ? (
            <>
              <div className="cash-session-info">
                <div><span><Clock3 />Ouverture</span><strong>Aujourd’hui · session de caisse</strong></div>
                <div><span><Banknote />Fond initial</span><strong>{formaterArgent(cashOpeningAmount)}</strong></div>
                <div><span><ArrowUpRight />Espèces attendues</span><strong>{formaterArgent(expectedCaisse)}</strong></div>
              </div>
              <div className="cash-session-actions">
                <Bouton variant="secondary" icon={<ArrowDownLeft />} onClick={() => setDialog('movement')}>Entrée / sortie</Bouton>
                <Bouton onClick={() => setDialog('close')}>Clôturer la caisse</Bouton>
              </div>
            </>
          ) : (
            <div className="cash-closed-state">
              <span><Wallet /></span><strong>Aucune session ouverte</strong><p>Ouvrez une session pour démarrer les ventes au détail.</p>
              <Bouton disabled={!activeStore || activeStore === 'Tous les magasins'} onClick={() => setDialog('open')}>Ouvrir la caisse</Bouton>
              {activeStore === 'Tous les magasins' && <p>Sélectionnez un magasin précis pour ouvrir sa caisse.</p>}
            </div>
          )}
        </article>
        <article className="cash-panel cash-method-panel">
          <div className="cash-panel-heading"><div><h2>Encaissements du jour</h2><p>Répartition par mode de paiement</p></div></div>
          {paiementMethods.map((methode) => (
            <div className="cash-method-row" key={methode.label}>
              <span><i className={`cash-method-dot cash-method-dot--${methode.tone}`} />{methode.label}</span>
              <strong>{formaterArgent(methode.amount)}</strong>
              <small>{paiementTotal > 0 ? Math.round((methode.amount / paiementTotal) * 100) : 0}%</small>
            </div>
          ))}
          <div className="cash-method-total"><span>Total indicatif</span><strong>{formaterArgent(paiementTotal)}</strong></div>
          <p className="cash-method-note">Le mobile money et la banque sont suivis hors du solde espèces.</p>
        </article>
      </section>
      <section className="cash-panel cash-movements">
        <div className="cash-panel-heading"><div><h2>Mouvements de caisse</h2><p>Opérations ajoutées dans cette session</p></div></div>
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
