import { useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  CalendarDays,
  CheckCircle2,
  Clock3,
  CreditCard,
  FileText,
  Printer,
  ReceiptText,
  Smartphone,
  Wallet,
} from 'lucide-react'
import BadgeStatut from '../../composants/commun/BadgeStatut'
import Bouton from '../../composants/commun/Bouton'
import CarteStatistique from '../../composants/commun/CarteStatistique'
import FenetreModale from '../../composants/commun/FenetreModale'
import { useApp } from '../../contextes/utiliserApplication'
import { TOUS_MAGASINS } from '../../donnees/donneesDemo'
import type { TypeMouvementCaisse } from '../../services/caisse'
import { calculerMontantTheorique, dateLocaleISO, montantEspecesVente } from '../../services/caisse'
import { formaterArgent } from '../../utilitaires/formatage'
import { messageErreurApi } from '../../utilitaires/messageErreurApi'
import './Caisse.css'

type DialogueCaisse = 'ouverture' | 'cloture' | 'mouvement' | null

function formaterDate(iso: string, avecHeure = false) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Date inconnue'
  return new Intl.DateTimeFormat('fr-FR', avecHeure
    ? { dateStyle: 'short', timeStyle: 'short' }
    : { dateStyle: 'long' }).format(date)
}

function modePaiement(vente: { [cle: string]: unknown }) {
  return String(vente.method ?? '').trim().toLocaleLowerCase('fr')
}

function valeurEcart(ecart: number) {
  if (ecart === 0) return 'Caisse équilibrée'
  return ecart > 0 ? 'Excédent' : 'Manque de caisse'
}

export default function Caisse() {
  const {
    cashSessionOpen,
    cashSessionNeedsClosing,
    cashOpeningAmount,
    cashSession,
    cashSessions,
    cashMovements,
    resources,
    startCashSession,
    closeCashSession,
    addCashMovement,
    activeStore,
    currentAccount,
    isOwner,
    hasPermission,
    notify,
  } = useApp()
  const navigate = useNavigate()
  const [dialogue, setDialogue] = useState<DialogueCaisse>(null)
  const [openingAmount, setOpeningAmount] = useState('')
  const [openingComment, setOpeningComment] = useState('')
  const [countedAmount, setCountedAmount] = useState('')
  const [closingReason, setClosingReason] = useState('')
  const [movementType, setMovementType] = useState<TypeMouvementCaisse>('Entrée')
  const [movementAmount, setMovementAmount] = useState('')
  const [movementReason, setMovementReason] = useState('')
  const [search, setSearch] = useState('')
  const [dateFilter, setDateFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('Toutes')
  const [cashAction, setCashAction] = useState(false)
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(cashSession?.id ?? null)
  const aujourdHui = new Date()
  const estCaissierResponsable = isOwner || cashSession?.cashierId === String(currentAccount.id)
  const peutCloturerSession = estCaissierResponsable || hasPermission(['Clôturer une autre caisse', 'Clôture forcée de caisse'])
  const selectedSession = cashSessions.find((session) => session.id === selectedSessionId) ?? cashSession ??
    [...cashSessions].sort((a, b) => b.openedAt.localeCompare(a.openedAt))[0] ?? null

  const historique = useMemo(() => cashSessions
    .filter((session) => statusFilter === 'Toutes' || (statusFilter === 'Ouverte' ? session.status === 'open' : session.status === 'closed'))
    .filter((session) => !dateFilter || dateLocaleISO(new Date(session.openedAt)) === dateFilter)
    .filter((session) => !search.trim() || `${session.cashier} ${session.store} ${session.id}`.toLocaleLowerCase('fr').includes(search.trim().toLocaleLowerCase('fr')))
    .sort((a, b) => b.openedAt.localeCompare(a.openedAt)), [cashSessions, dateFilter, search, statusFilter])

  const rapport = useMemo(() => {
    if (!selectedSession) return null
    const ventes = resources.sales.filter((vente) => (
      String(vente.cashSessionId ?? '') === selectedSession.id &&
      !['annulée', 'annulee', 'cancelled'].includes(String(vente.status ?? '').toLocaleLowerCase('fr'))
    ))
    const mouvements = cashMovements.filter((mouvement) => mouvement.sessionId === selectedSession.id)
    const ventesEspeces = ventes.reduce((total, vente) => total + montantEspecesVente(vente), 0)
    const ventesMobile = ventes.reduce((total, vente) => (
      ['mvola', 'orange money', 'airtel money'].includes(modePaiement(vente)) ? total + Number(vente.total ?? 0) : total
    ), 0)
    const ventesCarte = ventes.reduce((total, vente) => (
      ['carte bancaire', 'carte', 'card'].includes(modePaiement(vente)) ? total + Number(vente.total ?? 0) : total
    ), 0)
    const chiffreAffaires = ventes.reduce((total, vente) => total + Number(vente.total ?? 0), 0)
    const entrees = mouvements.filter((mouvement) => mouvement.type === 'Entrée')
      .reduce((total, mouvement) => total + mouvement.amount, 0)
    const depenses = mouvements.filter((mouvement) => mouvement.type === 'Dépense')
      .reduce((total, mouvement) => total + mouvement.amount, 0)
    const retraits = mouvements.filter((mouvement) => mouvement.type === 'Retrait')
      .reduce((total, mouvement) => total + mouvement.amount, 0)
    const sorties = depenses + retraits
    const theoriqueCalcule = calculerMontantTheorique(selectedSession.openingAmount, ventesEspeces, mouvements)
    const theorique = selectedSession.status === 'closed' && selectedSession.expectedAmount !== undefined
      ? selectedSession.expectedAmount
      : theoriqueCalcule
    const ecart = selectedSession.difference ?? 0
    return {
      ventes,
      mouvements,
      ventesEspeces,
      ventesMobile,
      ventesCarte,
      chiffreAffaires,
      entrees,
      depenses,
      retraits,
      sorties,
      theorique,
      montantReel: selectedSession.countedAmount,
      ecart,
    }
  }, [cashMovements, resources.sales, selectedSession])

  const sessionActiveVentes = cashSession
    ? resources.sales.filter((vente) => (
      String(vente.cashSessionId ?? '') === cashSession.id &&
      !['annulée', 'annulee', 'cancelled'].includes(String(vente.status ?? '').toLocaleLowerCase('fr'))
    ))
    : []
  const ventesEspecesActuelles = sessionActiveVentes
    .filter((vente) => !['annulée', 'annulee', 'cancelled'].includes(String(vente.status ?? '').toLocaleLowerCase('fr')))
    .reduce((total, vente) => total + montantEspecesVente(vente), 0)
  const ventesActuellesValides = sessionActiveVentes.filter((vente) => (
    !['annulée', 'annulee', 'cancelled'].includes(String(vente.status ?? '').toLocaleLowerCase('fr'))
  ))
  const ventesMobileActuelles = ventesActuellesValides.reduce((total, vente) => (
    ['mvola', 'orange money', 'airtel money'].includes(modePaiement(vente)) ? total + Number(vente.total ?? 0) : total
  ), 0)
  const ventesCarteActuelles = ventesActuellesValides.reduce((total, vente) => (
    ['carte bancaire', 'carte', 'card'].includes(modePaiement(vente)) ? total + Number(vente.total ?? 0) : total
  ), 0)
  const chiffreAffairesActuel = ventesActuellesValides.reduce((total, vente) => total + Number(vente.total ?? 0), 0)
  const mouvementsActuels = cashSession
    ? cashMovements.filter((mouvement) => mouvement.sessionId === cashSession.id)
    : []
  const montantTheoriqueActuel = cashSession
    ? calculerMontantTheorique(cashOpeningAmount, ventesEspecesActuelles, mouvementsActuels)
    : 0
  const ecartEstime = countedAmount === '' ? null : Number(countedAmount) - montantTheoriqueActuel

  async function ouvrirSession(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault()
    const montant = Number(openingAmount)
    if (!Number.isFinite(montant) || montant < 0) {
      notify('Fonds initial invalide', 'Le montant doit être supérieur ou égal à zéro.', 'error')
      return
    }
    try {
      setCashAction(true)
      const session = await startCashSession(montant, openingComment)
      setSelectedSessionId(session.id)
      setDialogue(null)
      setOpeningAmount('')
      setOpeningComment('')
      notify('Caisse ouverte', `Fonds initial de ${formaterArgent(montant)} enregistré.`, 'success')
    } catch (erreur) {
      notify('Ouverture impossible', messageErreurApi(erreur, 'La session n’a pas pu être ouverte.'), 'error')
    } finally {
      setCashAction(false)
    }
  }

  async function cloturerSession(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault()
    if (!cashSession || !rapport) return
    const montantReel = Number(countedAmount)
    if (!Number.isFinite(montantReel) || montantReel < 0) {
      notify('Montant compté invalide', 'Saisissez un montant supérieur ou égal à zéro.', 'error')
      return
    }
    const ecart = montantReel - montantTheoriqueActuel
    if (ecart !== 0 && !closingReason.trim()) {
      notify('Justification requise', 'Indiquez le motif de l’excédent ou du manque de caisse.', 'error')
      return
    }
    try {
      setCashAction(true)
      const sessionCloturee = await closeCashSession(montantReel, montantTheoriqueActuel, closingReason)
      const ecartEnregistre = sessionCloturee.difference ?? ecart
      setSelectedSessionId(cashSession.id)
      setDialogue(null)
      setCountedAmount('')
      setClosingReason('')
      notify('Caisse clôturée', `${valeurEcart(ecartEnregistre)} : ${formaterArgent(ecartEnregistre)}.`, ecartEnregistre === 0 ? 'success' : 'info')
    } catch (erreur) {
      notify('Clôture impossible', erreur instanceof Error ? erreur.message : 'La clôture n’a pas pu être enregistrée.', 'error')
    } finally {
      setCashAction(false)
    }
  }

  async function enregistrerMouvement(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault()
    const montant = Number(movementAmount)
    if (!Number.isFinite(montant) || montant <= 0 || !movementReason.trim()) {
      notify('Mouvement invalide', 'Saisissez un montant supérieur à zéro et un motif.', 'error')
      return
    }
    try {
      setCashAction(true)
      await addCashMovement(movementType, montant, movementReason)
      setDialogue(null)
      setMovementAmount('')
      setMovementReason('')
      notify('Mouvement enregistré', `${movementType} de ${formaterArgent(montant)}.`, 'success')
    } catch (erreur) {
      notify('Mouvement impossible', erreur instanceof Error ? erreur.message : 'Le mouvement n’a pas été enregistré.', 'error')
    } finally {
      setCashAction(false)
    }
  }

  return (
    <div className="cash-page">
      <header className="cash-hero">
        <div className="cash-hero-copy">
          <span className="cash-hero-kicker">Suivi journalier</span>
          <h1>Gestion de caisse</h1>
          <p>{formaterDate(aujourdHui.toISOString())} · {activeStore || 'Aucun magasin sélectionné'} · Caissier : {String(currentAccount.name || 'Non identifié')}</p>
        </div>
        {selectedSession && rapport && (
          <a className="cash-report-chip" href="#cash-daily-report"><ReceiptText aria-hidden="true" /> Rapport quotidien</a>
        )}
      </header>

      <section className="stats-grid cash-stats" aria-label="Résumé de la caisse">
        <CarteStatistique label="Fonds initial" value={formaterArgent(cashSession?.openingAmount ?? selectedSession?.openingAmount ?? 0)} detail={cashSessionOpen ? 'Session ouverte aujourd’hui' : 'Dernière session consultée'} icon={Wallet} tone="blue" />
        <CarteStatistique label="Ventes en espèces" value={formaterArgent(cashSession ? ventesEspecesActuelles : rapport?.ventesEspeces ?? 0)} detail="Uniquement la part encaissée en espèces" icon={Banknote} tone="green" />
        <CarteStatistique label="Montant théorique" value={cashSession ? formaterArgent(montantTheoriqueActuel) : rapport ? formaterArgent(rapport.theorique) : '—'} detail="Fonds + espèces + entrées − sorties" icon={ReceiptText} tone="sky" />
        <CarteStatistique label="Statut" value={cashSessionNeedsClosing ? 'À clôturer' : cashSessionOpen ? 'Caisse ouverte' : selectedSession?.status === 'closed' ? 'Clôturée' : 'Fermée'} detail={cashSessionNeedsClosing ? 'Clôturez la session de la veille avant d’en ouvrir une nouvelle' : cashSessionOpen ? 'Ventes et mouvements autorisés' : 'Aucune session ouverte'} icon={cashSessionOpen ? CheckCircle2 : AlertTriangle} tone="amber" />
      </section>

      <section className="cash-workspace">
        <article className="cash-panel">
          <div className="cash-panel-heading">
            <div className="cash-heading-title"><span className="cash-heading-icon"><Wallet aria-hidden="true" /></span><span><h2>Session de caisse</h2><p>Un caissier responsable par session</p></span></div>
            {cashSessionNeedsClosing ? <BadgeStatut status="À clôturer" /> : cashSessionOpen ? <span className="cash-session-badge"><i /> Caisse ouverte</span> : <BadgeStatut status={selectedSession?.status === 'closed' ? 'Clôturée' : 'Inactif'} />}
          </div>
          {cashSession ? (
            <>
              <div className="cash-session-open-state">
                <span className="cash-open-illustration"><Wallet aria-hidden="true" /><CheckCircle2 aria-hidden="true" /></span>
                <div><strong>Session en cours</strong><p>{cashSession.cashier} · {cashSession.store}</p></div>
              </div>
              <div className="cash-session-info">
                <div><span><CalendarDays />Date</span><strong>{formaterDate(cashSession.openedAt)}</strong></div>
                <div><span><Clock3 />Ouverture</span><strong>{formaterDate(cashSession.openedAt, true)}</strong></div>
                <div><span><Banknote />Fonds initial</span><strong>{formaterArgent(cashSession.openingAmount)}</strong></div>
                <div><span><ReceiptText />Montant théorique</span><strong>{formaterArgent(montantTheoriqueActuel)}</strong></div>
              </div>
              {cashSession.openingComment && <p className="cash-session-comment">Commentaire : {cashSession.openingComment}</p>}
              {cashSessionNeedsClosing && <p className="cash-session-comment" role="alert">Cette session date d’un jour précédent. Clôturez-la avant d’ouvrir la caisse du jour.</p>}
              {peutCloturerSession
                ? <div className="cash-session-actions">
                  {cashSessionOpen && estCaissierResponsable && <Bouton variant="secondary" icon={<ArrowUpRight />} onClick={() => setDialogue('mouvement')}>Nouveau mouvement</Bouton>}
                  <Bouton onClick={() => setDialogue('cloture')}>Clôturer la caisse</Bouton>
                </div>
                : <p className="cash-session-comment">Cette caisse est déjà ouverte et partagée : une nouvelle ouverture n’est pas nécessaire. Seul {cashSession.cashier} peut effectuer des mouvements ou clôturer cette session.</p>}
            </>
          ) : (
            <div className="cash-closed-state">
              <span className="cash-closed-illustration"><Wallet aria-hidden="true" /><i><CheckCircle2 aria-hidden="true" /></i></span>
              <strong>Aucune session ouverte</strong><p>Ouvrez une caisse pour associer les ventes à la session du jour.</p>
              <Bouton disabled={!activeStore || activeStore === TOUS_MAGASINS} onClick={() => setDialogue('ouverture')}>Ouvrir la caisse</Bouton>
              {activeStore === TOUS_MAGASINS && <p>Sélectionnez un magasin précis avant d’ouvrir une caisse.</p>}
            </div>
          )}
        </article>
        <article className="cash-panel cash-method-panel">
          <div className="cash-panel-heading">
            <div className="cash-heading-title"><span className="cash-heading-icon"><ReceiptText aria-hidden="true" /></span><span><h2>Encaissements</h2><p>{cashSession ? 'Ventes liées à la session ouverte' : 'Session sélectionnée dans l’historique'}</p></span></div>
          </div>
          {[
            { label: 'Espèces', amount: cashSession ? ventesEspecesActuelles : rapport?.ventesEspeces ?? 0, icon: Banknote },
            { label: 'Mobile Money', amount: cashSession ? ventesMobileActuelles : rapport?.ventesMobile ?? 0, icon: Smartphone },
            { label: 'Carte', amount: cashSession ? ventesCarteActuelles : rapport?.ventesCarte ?? 0, icon: CreditCard },
          ].map((mode) => (
            <div className="cash-method-row" key={mode.label}>
              <span className="cash-method-label"><mode.icon aria-hidden="true" />{mode.label}</span>
              <strong>{formaterArgent(mode.amount)}</strong>
            </div>
          ))}
          <div className="cash-method-total"><span><ReceiptText aria-hidden="true" /> Chiffre d’affaires total</span><strong>{formaterArgent(cashSession ? chiffreAffairesActuel : rapport?.chiffreAffaires ?? 0)}</strong></div>
          <p className="cash-method-note">{cashSession ? ventesActuellesValides.length : rapport?.ventes.length ?? 0} vente(s) associée(s) à la session.</p>
        </article>
      </section>

      <section className="cash-panel cash-movements">
        <div className="cash-panel-heading">
          <div className="cash-heading-title"><span className="cash-heading-icon"><ArrowUpRight aria-hidden="true" /></span><span><h2>Mouvements de caisse</h2><p>Entrées, dépenses et retraits de la session consultée</p></span></div>
          {cashSession && cashSessionOpen && estCaissierResponsable && <Bouton variant="secondary" icon={<ArrowDownLeft />} onClick={() => setDialogue('mouvement')}>Nouveau mouvement</Bouton>}
        </div>
        <div className="cash-movement-head"><span>DATE / HEURE</span><span>TYPE</span><span>MOTIF / RÉFÉRENCE</span><span>MONTANT</span><span>STATUT</span><span /></div>
        {rapport?.mouvements.length ? rapport.mouvements.map((mouvement) => (
          <div className="cash-movement-row" key={mouvement.id}>
            <span>{formaterDate(mouvement.occurredAt, true)}</span>
            <span className={mouvement.type === 'Entrée' ? 'cash-in' : 'cash-out'}>{mouvement.type === 'Entrée' ? <ArrowDownLeft /> : <ArrowUpRight />}{mouvement.type}</span>
            <span>{mouvement.reason}<small className="cash-reference">{mouvement.reference}</small></span>
            <strong>{mouvement.type === 'Entrée' ? '+' : '−'}{formaterArgent(mouvement.amount)}</strong>
            <BadgeStatut status="Validé" />
            <button type="button" className="cash-detail-button" onClick={() => navigate(`/details/cash-movement/${mouvement.id}`, {
              state: {
                record: mouvement,
                title: `Mouvement de caisse ${mouvement.reference}`,
                description: `${selectedSession?.store ?? ''} · ${selectedSession?.cashier ?? ''}`,
                fields: [
                  { key: 'occurredAt', label: 'Date' }, { key: 'type', label: 'Type' }, { key: 'reason', label: 'Motif' },
                  { key: 'reference', label: 'Référence' }, { key: 'amount', label: 'Montant' },
                ],
                backTo: '/cash',
              },
            })}>Détail</button>
          </div>
        )) : <div className="cash-empty">Aucun mouvement enregistré pour cette session.</div>}
      </section>

      <section className="cash-panel cash-history">
        <div className="cash-panel-heading">
          <div className="cash-heading-title"><span className="cash-heading-icon"><Clock3 aria-hidden="true" /></span><span><h2>Historique de caisse</h2><p>{cashSessions.length} session(s) enregistrée(s) et partagée(s)</p></span></div>
        </div>
        <div className="cash-history-filters">
          <label><span>Recherche</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Caissier, magasin ou référence" /></label>
          <label><span>Date</span><input type="date" value={dateFilter} onChange={(event) => setDateFilter(event.target.value)} /></label>
          <label><span>Statut</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option>Toutes</option><option>Ouverte</option><option>Clôturée</option></select></label>
        </div>
        <div className="cash-history-table-wrap">
          <table className="cash-history-table">
            <thead><tr><th>Date</th><th>Caissier</th><th>Fonds initial</th><th>Ventes espèces</th><th>Théorique</th><th>Réel</th><th>Écart</th><th>Ouverture</th><th>Clôture</th><th>Statut</th><th>Actions</th></tr></thead>
            <tbody>
              {historique.map((session) => {
                const sessionVentes = resources.sales.filter((vente) => (
                  String(vente.cashSessionId ?? '') === session.id &&
                  !['annulée', 'annulee', 'cancelled'].includes(String(vente.status ?? '').toLocaleLowerCase('fr'))
                ))
                const sessionCash = sessionVentes.reduce((total, vente) => total + montantEspecesVente(vente), 0)
                const sessionMovements = cashMovements.filter((mouvement) => mouvement.sessionId === session.id)
                const sessionExpected = session.expectedAmount ?? calculerMontantTheorique(session.openingAmount, sessionCash, sessionMovements)
                return (
                  <tr key={session.id} className={selectedSession?.id === session.id ? 'cash-history-row--selected' : ''}>
                    <td>{formaterDate(session.openedAt)}</td><td>{session.cashier}</td><td>{formaterArgent(session.openingAmount)}</td>
                    <td>{formaterArgent(sessionCash)}</td><td>{formaterArgent(sessionExpected)}</td>
                    <td>{session.countedAmount === undefined ? '—' : formaterArgent(session.countedAmount)}</td>
                    <td>{session.difference === undefined ? '—' : formaterArgent(session.difference)}</td>
                    <td>{formaterDate(session.openedAt, true)}</td><td>{session.closedAt ? formaterDate(session.closedAt, true) : '—'}</td>
                    <td><BadgeStatut status={session.status === 'open' ? 'Ouverte' : 'Clôturée'} /></td>
                    <td><button className="cash-detail-button" type="button" onClick={() => navigate(`/details/cash/${session.id}`, {
                      state: {
                        record: session,
                        title: `Caisse ${session.id}`,
                        description: `${session.store} · ${session.cashier}`,
                        fields: [
                          { key: 'openedAt', label: 'Ouverture' }, { key: 'closedAt', label: 'Clôture' }, { key: 'cashier', label: 'Caissier' },
                          { key: 'store', label: 'Magasin' }, { key: 'openingAmount', label: 'Fonds initial' }, { key: 'expectedAmount', label: 'Montant théorique' },
                          { key: 'countedAmount', label: 'Montant compté' }, { key: 'difference', label: 'Écart' }, { key: 'status', label: 'Statut' },
                        ],
                        backTo: '/cash',
                      },
                    })}>Consulter</button></td>
                  </tr>
                )
              })}
              {historique.length === 0 && <tr><td colSpan={11} className="cash-history-empty">Aucune session ne correspond à ces filtres.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {selectedSession && rapport && (
        <section id="cash-daily-report" className="cash-panel cash-print-report">
          <div className="cash-panel-heading">
            <div className="cash-heading-title"><span className="cash-heading-icon"><FileText aria-hidden="true" /></span><span><h2>Rapport journalier</h2><p>{formaterDate(selectedSession.openedAt)} · {selectedSession.store} · {selectedSession.cashier}</p></span></div>
            <Bouton variant="secondary" icon={<Printer />} onClick={() => window.print()}>Imprimer le rapport</Bouton>
          </div>
          <div className="cash-report-grid">
            <div><span>Nombre de ventes</span><strong>{rapport.ventes.length}</strong></div>
            <div><span>Chiffre d’affaires total</span><strong>{formaterArgent(rapport.chiffreAffaires)}</strong></div>
            <div><span>Ventes en espèces</span><strong>{formaterArgent(rapport.ventesEspeces)}</strong></div>
            <div><span>Ventes Mobile Money</span><strong>{formaterArgent(rapport.ventesMobile)}</strong></div>
            <div><span>Ventes par carte</span><strong>{formaterArgent(rapport.ventesCarte)}</strong></div>
            <div><span>Fonds initial</span><strong>{formaterArgent(selectedSession.openingAmount)}</strong></div>
            <div><span>Entrées</span><strong>{formaterArgent(rapport.entrees)}</strong></div>
            <div><span>Dépenses</span><strong>{formaterArgent(rapport.depenses)}</strong></div>
            <div><span>Retraits</span><strong>{formaterArgent(rapport.retraits)}</strong></div>
            <div><span>Montant théorique</span><strong>{formaterArgent(rapport.theorique)}</strong></div>
            <div><span>Montant compté</span><strong>{rapport.montantReel === undefined ? 'En attente de clôture' : formaterArgent(rapport.montantReel)}</strong></div>
            <div><span>Écart final</span><strong className={rapport.ecart === 0 ? '' : rapport.ecart > 0 ? 'cash-surplus' : 'cash-shortage'}>{selectedSession.difference === undefined ? 'En attente de clôture' : `${valeurEcart(rapport.ecart)} · ${formaterArgent(rapport.ecart)}`}</strong></div>
          </div>
          {selectedSession.closingReason && <p className="cash-session-comment">Justification de clôture : {selectedSession.closingReason}</p>}
        </section>
      )}

      {dialogue === 'ouverture' && <FenetreModale title="Ouvrir la caisse" description="Un seul caissier est responsable de cette session." onClose={() => setDialogue(null)}>
        <form className="form-grid cash-form" onSubmit={ouvrirSession}>
          <label className="form-field"><span>Date</span><input value={formaterDate(aujourdHui.toISOString())} readOnly /></label>
          <label className="form-field"><span>Caissier connecté</span><input value={String(currentAccount.name || 'Non identifié')} readOnly /></label>
          <label className="form-field form-field--full"><span>Montant initial en espèces (Ar) *</span><input type="number" min="0" step="1" required value={openingAmount} onChange={(event) => setOpeningAmount(event.target.value)} autoFocus /></label>
          <label className="form-field form-field--full"><span>Commentaire facultatif</span><textarea value={openingComment} onChange={(event) => setOpeningComment(event.target.value)} rows={3} /></label>
          <div className="form-actions"><Bouton variant="secondary" type="button" disabled={cashAction} onClick={() => setDialogue(null)}>Annuler</Bouton><Bouton type="submit" disabled={cashAction}>{cashAction ? 'Ouverture…' : 'Ouvrir la caisse'}</Bouton></div>
        </form>
      </FenetreModale>}

      {dialogue === 'cloture' && cashSession && peutCloturerSession && <FenetreModale title="Clôturer la caisse" description="Vérifiez les totaux puis saisissez les espèces réellement comptées." onClose={() => setDialogue(null)}>
        <form className="form-grid cash-form" onSubmit={cloturerSession}>
          <div className="cash-close-summary">
            <div><span>Fonds initial</span><strong>{formaterArgent(cashSession.openingAmount)}</strong></div>
            <div><span>Ventes en espèces</span><strong>{formaterArgent(ventesEspecesActuelles)}</strong></div>
            <div><span>Total des entrées</span><strong>{formaterArgent(mouvementsActuels.filter((mouvement) => mouvement.type === 'Entrée').reduce((total, mouvement) => total + mouvement.amount, 0))}</strong></div>
            <div><span>Total des sorties</span><strong>{formaterArgent(mouvementsActuels.filter((mouvement) => mouvement.type !== 'Entrée').reduce((total, mouvement) => total + mouvement.amount, 0))}</strong></div>
            <div className="cash-close-total"><span>Montant théorique</span><strong>{formaterArgent(montantTheoriqueActuel)}</strong></div>
          </div>
          <label className="form-field form-field--full"><span>Montant réellement compté (Ar) *</span><input type="number" min="0" step="1" required value={countedAmount} onChange={(event) => setCountedAmount(event.target.value)} autoFocus /></label>
          {ecartEstime !== null && <p className={`cash-difference ${ecartEstime === 0 ? '' : 'cash-difference--warn'}`}>{valeurEcart(ecartEstime)} : {formaterArgent(ecartEstime)}</p>}
          {ecartEstime !== null && ecartEstime !== 0 && <label className="form-field form-field--full"><span>Motif de l’écart *</span><textarea required value={closingReason} onChange={(event) => setClosingReason(event.target.value)} rows={3} /></label>}
          <div className="form-actions"><Bouton variant="secondary" type="button" disabled={cashAction} onClick={() => setDialogue(null)}>Annuler</Bouton><Bouton type="submit" disabled={cashAction}>{cashAction ? 'Clôture…' : 'Confirmer la clôture'}</Bouton></div>
        </form>
      </FenetreModale>}

      {dialogue === 'mouvement' && cashSessionOpen && estCaissierResponsable && <FenetreModale title="Nouveau mouvement" description="Les mouvements ne sont possibles que pendant une session ouverte." onClose={() => setDialogue(null)}>
        <form className="form-grid cash-form" onSubmit={enregistrerMouvement}>
          <label className="form-field"><span>Type *</span><select value={movementType} onChange={(event) => setMovementType(event.target.value as TypeMouvementCaisse)}><option>Entrée</option><option>Dépense</option><option>Retrait</option></select></label>
          <label className="form-field"><span>Montant (Ar) *</span><input type="number" min="1" step="1" required value={movementAmount} onChange={(event) => setMovementAmount(event.target.value)} /></label>
          <label className="form-field form-field--full"><span>Motif *</span><input required value={movementReason} onChange={(event) => setMovementReason(event.target.value)} placeholder="Ex. achat de fournitures ou remise en banque" /></label>
          <div className="form-actions"><Bouton variant="secondary" type="button" disabled={cashAction} onClick={() => setDialogue(null)}>Annuler</Bouton><Bouton type="submit" disabled={cashAction}>{cashAction ? 'Enregistrement…' : 'Enregistrer le mouvement'}</Bouton></div>
        </form>
      </FenetreModale>}
    </div>
  )
}
