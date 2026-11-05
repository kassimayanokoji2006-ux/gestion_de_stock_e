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
  const { cashSessionOpen, cashOpeningAmount, cashMovements, resources, startCashSession, closeCashSession, addCashMovement, activeStore, notify } = useApp()
  const [dialog, setDialog] = useState<'open' | 'close' | 'movement' | null>(null)
  const [openingAmount, setOpeningAmount] = useState('')
  const [countedAmount, setCountedAmount] = useState('')
  const [movementType, setMovementType] = useState<'Entrée' | 'Sortie'>('Entrée')
  const [movementAmount, setMovementAmount] = useState('')
  const [movementReason, setMovementReason] = useState('')
  const cashSales = resources.sales
    .filter((sale) => sale.method === 'Espèces')
    .reduce((total, sale) => total + Number(sale.total), 0)
  const paymentTotals = resources.payments.reduce((totals, payment) => {
    const method = String(payment.method)
    if (method === 'Espèces') totals.cash += Number(payment.amount)
    else if (['MVola', 'Orange Money', 'Airtel Money'].includes(method)) totals.mobile += Number(payment.amount)
    else totals.bank += Number(payment.amount)
    return totals
  }, { cash: 0, mobile: 0, bank: 0 })
  const paymentTotal = paymentTotals.cash + paymentTotals.mobile + paymentTotals.bank
  const paymentMethods = [
    { label: 'Espèces', amount: paymentTotals.cash, tone: 'cash' },
    { label: 'Mobile money', amount: paymentTotals.mobile, tone: 'mobile' },
    { label: 'Banque', amount: paymentTotals.bank, tone: 'bank' },
  ]
  const expectedCash = cashOpeningAmount + cashSales + cashMovements.reduce((total, item) => total + (item.type === 'Entrée' ? item.amount : -item.amount), 0)

  function openSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!activeStore || activeStore === 'Tous les magasins') {
      notify('Magasin requis', 'Sélectionnez un magasin précis avant d’ouvrir une caisse.', 'error')
      return
    }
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
    addCashMovement({
      id: `MVT-${Date.now()}`,
      type: movementType,
      amount,
      reason: movementReason.trim(),
      time: new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(new Date()),
    })
    setDialog(null)
    setMovementAmount('')
    setMovementReason('')
    notify('Mouvement de caisse en démo', `${movementType} de ${formatMoney(amount)} enregistrée dans cette session uniquement.`, 'success')
  }

  return (
    <div className="cash-page">
      <PageHeading eyebrow="Espèces & écarts" title="Gestion de la caisse" description={`Suivez l’ouverture, les mouvements et la clôture — ${activeStore}.`} actions={<Button variant="secondary" icon={<Printer />} onClick={() => window.print()}>Imprimer le rapport</Button>} />
      <div className="cash-demo-banner"><span className="demo-dot" /> Caisse indépendante pour {activeStore} · données de démonstration locales.</div>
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
              <Button disabled={!activeStore || activeStore === 'Tous les magasins'} onClick={() => setDialog('open')}>Ouvrir la caisse</Button>
              {activeStore === 'Tous les magasins' && <p>Sélectionnez un magasin précis pour ouvrir sa caisse.</p>}
            </div>
          )}
        </article>
        <article className="cash-panel cash-method-panel">
          <div className="cash-panel-heading"><div><h2>Encaissements du jour</h2><p>Exemples par mode de paiement</p></div></div>
          {paymentMethods.map((method) => (
            <div className="cash-method-row" key={method.label}>
              <span><i className={`cash-method-dot cash-method-dot--${method.tone}`} />{method.label}</span>
              <strong>{formatMoney(method.amount)}</strong>
              <small>{paymentTotal > 0 ? Math.round((method.amount / paymentTotal) * 100) : 0}%</small>
            </div>
          ))}
          <div className="cash-method-total"><span>Total indicatif</span><strong>{formatMoney(paymentTotal)}</strong></div>
          <p className="cash-method-note">Le mobile money et la banque sont suivis hors du solde espèces.</p>
        </article>
      </section>
      <section className="cash-panel cash-movements">
        <div className="cash-panel-heading"><div><h2>Mouvements de caisse</h2><p>Opérations ajoutées dans cette session</p></div></div>
        <div className="cash-movement-head"><span>HEURE</span><span>MOUVEMENT</span><span>MOTIF</span><span>MONTANT</span><span>STATUT</span></div>
        {cashMovements.length === 0 ? <div className="cash-empty">Aucune entrée ou sortie manuelle pour cette session.</div> : cashMovements.map((movement) => (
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
