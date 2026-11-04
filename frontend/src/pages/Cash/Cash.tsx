import { useState, type FormEvent } from 'react'
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, Banknote, Clock3, Printer, Wallet } from 'lucide-react'
import Button from '../../components/common/Button'
import PageHeading from '../../components/common/PageHeading'
import Modal from '../../components/common/Modal'
import StatCard from '../../components/common/StatCard'
import StatusBadge from '../../components/common/StatusBadge'
import { useApp } from '../../contexts/useApp'
import { formatMoney } from '../../utils/format'
import './Cash.css'

export default function Cash() {
  const { cashSessionOpen, cashOpeningAmount, startCashSession, closeCashSession, activeStore, notify } = useApp()
  const [dialog, setDialog] = useState<'open' | 'close' | 'movement' | null>(null)
  const [openingAmount, setOpeningAmount] = useState('')
  const [countedAmount, setCountedAmount] = useState('')
  const [movementType, setMovementType] = useState<'Entrée' | 'Sortie'>('Entrée')
  const [movementAmount, setMovementAmount] = useState('')
  const [movementReason, setMovementReason] = useState('')
  const [movements, setMovements] = useState<Array<{ id: string; type: string; amount: number; reason: string; time: string }>>([])
  const expectedCash = cashOpeningAmount + 286000 + movements.reduce((total, item) => total + (item.type === 'Entrée' ? item.amount : -item.amount), 0)

  function openSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const amount = Number(openingAmount)
    if (!Number.isFinite(amount) || amount < 0) return
    startCashSession(amount)
    setDialog(null)
    setOpeningAmount('')
    notify('Ouverture de caisse (démo)', `Fond initial de ${formatMoney(amount)}. Cette session n’est pas enregistrée sur le serveur.`, 'success')
  }

  function closeSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const counted = Number(countedAmount)
    if (!Number.isFinite(counted) || counted < 0) return
    const difference = counted - expectedCash
    closeCashSession()
    setDialog(null)
    setCountedAmount('')
    notify('Clôture simulée', `Écart constaté : ${formatMoney(difference)}. Résultat local de démonstration.`, difference === 0 ? 'success' : 'info')
  }

  function addMovement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const amount = Number(movementAmount)
    if (!movementReason.trim() || !Number.isFinite(amount) || amount <= 0) return
    setMovements((current) => [{
      id: `MVT-${Date.now()}`,
      type: movementType,
      amount,
      reason: movementReason.trim(),
      time: new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(new Date()),
    }, ...current])
    setDialog(null)
    setMovementAmount('')
    setMovementReason('')
    notify('Mouvement de caisse en démo', `${movementType} de ${formatMoney(amount)} enregistrée dans cette session uniquement.`, 'success')
  }

  return (
    <div className="cash-page">
      <PageHeading eyebrow="Espèces & écarts" title="Gestion de la caisse" description={`Suivez l’ouverture, les mouvements et la clôture — ${activeStore}.`} actions={<Button variant="secondary" icon={<Printer />} onClick={() => window.print()}>Imprimer le rapport</Button>} />
      <div className="cash-demo-banner"><span className="demo-dot" /> Session et chiffres de caisse simulés pour la démonstration.</div>
      <section className="stats-grid cash-stats">
        <StatCard label="État de session" value={cashSessionOpen ? 'Ouverte' : 'Fermée'} detail={cashSessionOpen ? 'Ouverte par Rado R.' : 'Aucune session en cours'} icon={Wallet} tone={cashSessionOpen ? 'green' : 'blue'} />
        <StatCard label="Fond de caisse" value={formatMoney(cashOpeningAmount)} detail={cashSessionOpen ? 'Montant saisi à l’ouverture' : 'En attente d’ouverture'} icon={Banknote} tone="sky" />
        <StatCard label="Solde théorique" value={cashSessionOpen ? formatMoney(expectedCash) : '—'} detail="Inclut des ventes d’exemple" icon={ArrowUpRight} tone="green" />
        <StatCard label="Écart de clôture" value="À calculer" detail="Sera calculé au comptage" icon={AlertTriangle} tone="amber" />
      </section>
      <section className="cash-workspace">
        <article className="cash-panel">
          <div className="cash-panel-heading"><div><h2>Session de caisse</h2><p>Cycle de travail de l’utilisateur</p></div><StatusBadge status={cashSessionOpen ? 'Actif' : 'Inactif'} /></div>
          {cashSessionOpen ? (
            <>
              <div className="cash-session-info">
                <div><span><Clock3 />Ouverture</span><strong>Aujourd’hui · session de démonstration</strong></div>
                <div><span><Banknote />Fond initial</span><strong>{formatMoney(cashOpeningAmount)}</strong></div>
                <div><span><ArrowUpRight />Espèces attendues</span><strong>{formatMoney(expectedCash)}</strong></div>
              </div>
              <div className="cash-session-actions">
                <Button variant="secondary" icon={<ArrowDownLeft />} onClick={() => setDialog('movement')}>Entrée / sortie</Button>
                <Button onClick={() => setDialog('close')}>Clôturer la caisse</Button>
              </div>
            </>
          ) : (
            <div className="cash-closed-state">
              <span><Wallet /></span><strong>Aucune session ouverte</strong><p>Ouvrez une session pour démarrer les ventes au détail.</p>
              <Button onClick={() => setDialog('open')}>Ouvrir la caisse</Button>
            </div>
          )}
        </article>
        <article className="cash-panel cash-method-panel">
          <div className="cash-panel-heading"><div><h2>Encaissements du jour</h2><p>Exemples par mode de paiement</p></div></div>
          <div className="cash-method-row"><span><i className="cash-method-dot cash-method-dot--cash" />Espèces</span><strong>2 146 000 Ar</strong><small>72%</small></div>
          <div className="cash-method-row"><span><i className="cash-method-dot cash-method-dot--mobile" />Mobile money</span><strong>628 000 Ar</strong><small>21%</small></div>
          <div className="cash-method-row"><span><i className="cash-method-dot cash-method-dot--bank" />Banque</span><strong>214 000 Ar</strong><small>7%</small></div>
          <div className="cash-method-total"><span>Total indicatif</span><strong>2 988 000 Ar</strong></div>
          <p className="cash-method-note">Le mobile money et la banque sont suivis hors du solde espèces.</p>
        </article>
      </section>
      <section className="cash-panel cash-movements">
        <div className="cash-panel-heading"><div><h2>Mouvements de caisse</h2><p>Opérations ajoutées dans cette session</p></div></div>
        <div className="cash-movement-head"><span>HEURE</span><span>MOUVEMENT</span><span>MOTIF</span><span>MONTANT</span><span>STATUT</span></div>
        {movements.length === 0 ? <div className="cash-empty">Aucune entrée ou sortie manuelle pour cette session.</div> : movements.map((movement) => (
          <div className="cash-movement-row" key={movement.id}>
            <span>{movement.time}</span><span className={movement.type === 'Entrée' ? 'cash-in' : 'cash-out'}>{movement.type === 'Entrée' ? <ArrowDownLeft /> : <ArrowUpRight />}{movement.type}</span><span>{movement.reason}</span><strong>{movement.type === 'Entrée' ? '+' : '−'}{formatMoney(movement.amount)}</strong><StatusBadge status="Validé" />
          </div>
        ))}
      </section>
      {dialog === 'open' && <Modal title="Ouvrir la caisse" description="Le fond initial reste dans cette session de démonstration." onClose={() => setDialog(null)}>
        <form className="form-grid cash-form" onSubmit={openSession}><label className="form-field form-field--full"><span>Fond de caisse initial (Ar) *</span><input type="number" min="0" required value={openingAmount} onChange={(event) => setOpeningAmount(event.target.value)} autoFocus /></label><div className="form-actions"><Button variant="secondary" type="button" onClick={() => setDialog(null)}>Annuler</Button><Button type="submit">Ouvrir la session</Button></div></form>
      </Modal>}
      {dialog === 'close' && <Modal title="Clôturer la caisse" description={`Espèces théoriquement attendues : ${formatMoney(expectedCash)}.`} onClose={() => setDialog(null)}>
        <form className="form-grid cash-form" onSubmit={closeSession}><label className="form-field form-field--full"><span>Espèces comptées (Ar) *</span><input type="number" min="0" required value={countedAmount} onChange={(event) => setCountedAmount(event.target.value)} autoFocus /></label>{countedAmount !== '' && <p className={`cash-difference ${Number(countedAmount) - expectedCash === 0 ? '' : 'cash-difference--warn'}`}>Écart estimé : {formatMoney(Number(countedAmount) - expectedCash)}</p>}<div className="form-actions"><Button variant="secondary" type="button" onClick={() => setDialog(null)}>Annuler</Button><Button type="submit">Clôturer et calculer l’écart</Button></div></form>
      </Modal>}
      {dialog === 'movement' && <Modal title="Entrée ou sortie de caisse" description="Chaque mouvement exige un motif. Saisie locale de démonstration." onClose={() => setDialog(null)}>
        <form className="form-grid cash-form" onSubmit={addMovement}><label className="form-field"><span>Type *</span><select value={movementType} onChange={(event) => setMovementType(event.target.value as 'Entrée' | 'Sortie')}><option>Entrée</option><option>Sortie</option></select></label><label className="form-field"><span>Montant (Ar) *</span><input type="number" min="1" required value={movementAmount} onChange={(event) => setMovementAmount(event.target.value)} /></label><label className="form-field form-field--full"><span>Motif *</span><input required value={movementReason} onChange={(event) => setMovementReason(event.target.value)} placeholder="Ex. achat de fournitures" /></label><div className="form-actions"><Button variant="secondary" type="button" onClick={() => setDialog(null)}>Annuler</Button><Button type="submit">Enregistrer en démo</Button></div></form>
      </Modal>}
    </div>
  )
}
