import { useMemo, useState, type FormEvent } from 'react'
import { AlertTriangle, MessageCircle, Plus, Scale, Wallet } from 'lucide-react'
import Button from '../../components/common/Button'
import Modal from '../../components/common/Modal'
import PageHeading from '../../components/common/PageHeading'
import StatusBadge from '../../components/common/StatusBadge'
import { useApp } from '../../contexts/useApp'
import type { DemoRecord } from '../../types'
import { formatMoney } from '../../utils/format'
import './Receivables.css'

type Receivable = DemoRecord & {
  id: string
  customer: string
  dueDate: string
  amount: number
  paid: number
  status: string
}

function daysPastDue(date: string) {
  const [day, month, year] = date.split('/').map(Number)
  if (!day || !month || !year) return 0
  const due = new Date(year, month - 1, day)
  const today = new Date(2026, 10, 4)
  return Math.floor((today.getTime() - due.getTime()) / 86400000)
}

export default function Receivables() {
  const { resources, addRecord, updateRecord, notify, hasPermission, isOwner } = useApp()
  const [filter, setFilter] = useState('Toutes')
  const [dialogRecord, setDialogRecord] = useState<Receivable | null>(null)
  const [action, setAction] = useState<'payment' | 'writeoff' | 'dispute' | null>(null)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('Espèces')
  const [reference, setReference] = useState('')
  const [reason, setReason] = useState('')

  const receivables = resources.receivables as Receivable[]
  const canManageCredit = isOwner || hasPermission('Gérer clients et crédit')
  const openReceivables = receivables.filter((item) => item.status !== 'Litige' && item.status !== 'Abandonnée' && item.paid < item.amount)
  const lateTotal = openReceivables.filter((item) => daysPastDue(item.dueDate) > 0).reduce((sum, item) => sum + item.amount - item.paid, 0)
  const outstandingTotal = openReceivables.reduce((sum, item) => sum + item.amount - item.paid, 0)

  const visibleReceivables = useMemo(() => receivables.filter((item) => {
    const lateDays = daysPastDue(item.dueDate)
    if (filter === 'En retard') return lateDays > 0 && item.status !== 'Litige'
    if (filter === '0 à 30 jours') return lateDays >= 0 && lateDays <= 30
    if (filter === '31 à 60 jours') return lateDays >= 31 && lateDays <= 60
    if (filter === 'Plus de 60 jours') return lateDays > 60
    if (filter === 'Litiges') return item.status === 'Litige'
    return true
  }), [receivables, filter])

  function startAction(receivable: Receivable, nextAction: 'payment' | 'writeoff' | 'dispute') {
    setDialogRecord(receivable)
    setAction(nextAction)
    setAmount('')
    setReference('')
    setReason('')
  }

  function applyPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canManageCredit) {
      notify('Permission insuffisante', 'Votre compte peut consulter les créances, mais pas enregistrer un paiement.', 'error')
      return
    }
    if (!dialogRecord) return
    const paymentAmount = Number(amount)
    const remaining = dialogRecord.amount - dialogRecord.paid
    const requiresReference = ['MVola', 'Orange Money', 'Airtel Money', 'Virement', 'Chèque'].includes(method)
    if (!Number.isInteger(paymentAmount) || paymentAmount <= 0 || paymentAmount > remaining) {
      notify('Montant invalide', `Saisissez un montant entier entre 1 et ${formatMoney(remaining)}.`, 'error')
      return
    }
    if (requiresReference && !reference.trim()) {
      notify('Référence requise', 'Saisissez la référence du paiement mobile ou bancaire.', 'error')
      return
    }
    if (reference && resources.payments.some((payment) => payment.reference === reference.trim())) {
      notify('Référence déjà utilisée', 'Cette référence figure déjà dans les paiements de démonstration.', 'error')
      return
    }
    const nextPaid = dialogRecord.paid + paymentAmount
    updateRecord('receivables', { ...dialogRecord, paid: nextPaid, status: nextPaid >= dialogRecord.amount ? 'Réglée' : 'En cours' })
    const customer = resources.customers.find((item) => item.name === dialogRecord.customer)
    if (customer) updateRecord('customers', { ...customer, balance: Math.max(0, Number(customer.balance) - paymentAmount) })
    addRecord('payments', {
      id: `PAY-DEMO-${String(resources.payments.length + 1).padStart(3, '0')}`,
      party: dialogRecord.customer,
      method,
      reference: reference.trim() || '—',
      amount: paymentAmount,
      date: new Intl.DateTimeFormat('fr-FR').format(new Date()),
      status: ['MVola', 'Orange Money', 'Airtel Money'].includes(method) ? 'À vérifier' : 'Confirmé',
    })
    addRecord('activity', {
      id: `ACT-DEMO-${String(resources.activity.length + 1).padStart(3, '0')}`,
      actor: 'Rado R.',
      action: 'Paiement reçu',
      detail: `${dialogRecord.customer} · ${formatMoney(paymentAmount)} · ${dialogRecord.id}`,
      date: new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date()),
      status: 'Traçable',
    })
    closeDialog()
    notify('Paiement partiel enregistré en démo', `${formatMoney(paymentAmount)} imputés à ${dialogRecord.id}.`, 'success')
  }

  function applyWriteoff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isOwner) {
      notify('Action réservée au propriétaire', 'Seul le propriétaire peut abandonner une créance.', 'error')
      return
    }
    if (!dialogRecord || !reason.trim()) return
    if (!window.confirm(`Confirmer l’abandon local du solde de ${formatMoney(dialogRecord.amount - dialogRecord.paid)} pour ${dialogRecord.customer} ?`)) return
    const balance = Number(dialogRecord.amount) - Number(dialogRecord.paid)
    updateRecord('receivables', { ...dialogRecord, status: 'Abandonnée' })
    const customer = resources.customers.find((item) => item.name === dialogRecord.customer)
    if (customer) updateRecord('customers', { ...customer, balance: Math.max(0, Number(customer.balance) - balance) })
    addRecord('activity', {
      id: `ACT-DEMO-${String(resources.activity.length + 1).padStart(3, '0')}`,
      actor: 'Rado R.',
      action: 'Abandon de créance',
      detail: `${dialogRecord.id} · ${reason.trim()}`,
      date: new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date()),
      status: 'Traçable',
    })
    closeDialog()
    notify('Abandon simulé', 'La créance est conservée et marquée comme abandonnée dans la démo.', 'success')
  }

  function toggleDispute(receivable: Receivable) {
    if (!canManageCredit) {
      notify('Permission insuffisante', 'Votre compte ne peut pas modifier le statut des créances.', 'error')
      return
    }
    const status = receivable.status === 'Litige' ? 'En cours' : 'Litige'
    updateRecord('receivables', { ...receivable, status })
    notify(status === 'Litige' ? 'Créance mise en litige' : 'Litige clôturé', 'L’action reste locale à la démonstration.', 'success')
  }

  function closeDialog() {
    setDialogRecord(null)
    setAction(null)
  }

  function reminderUrl(receivable: Receivable) {
    const customer = resources.customers.find((item) => item.name === receivable.customer)
    const phone = String(customer?.phone ?? '').replace(/\D/g, '')
    if (!phone) {
      notify('Téléphone indisponible', 'Ajoutez un numéro au client avant de préparer une relance.', 'error')
      return
    }
    const remaining = receivable.amount - receivable.paid
    const text = `Bonjour ${receivable.customer}, nous vous rappelons que la facture ${receivable.id} de ${formatMoney(remaining)} est à régler. Merci.`
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
  }

  return (
    <div className="receivables-page">
      <PageHeading eyebrow="Suivi du crédit" title="Dettes & créances" description="Suivez les échéances, imputez les règlements et préparez les relances clients." />
      <div className="receivables-demo-banner"><span className="demo-dot" /> Paiements, relances et abandons sont simulés. Aucun argent ni message réel n’est envoyé.</div>
      <section className="receivable-summary">
        <article><span>Créances ouvertes</span><strong>{formatMoney(outstandingTotal)}</strong><small>{openReceivables.length} facture(s) non soldée(s)</small></article>
        <article className="receivable-summary--late"><span>Montant en retard</span><strong>{formatMoney(lateTotal)}</strong><small>{openReceivables.filter((item) => daysPastDue(item.dueDate) > 0).length} facture(s) échue(s)</small></article>
        <article><span>Solde fournisseur</span><strong>{formatMoney(resources.suppliers.reduce((sum, item) => sum + Number(item.balance), 0))}</strong><small>Données fournisseurs de démonstration</small></article>
      </section>
      <div className="receivable-filters" role="group" aria-label="Filtrer les créances">
        {['Toutes', 'En retard', '0 à 30 jours', '31 à 60 jours', 'Plus de 60 jours', 'Litiges'].map((option) => <button type="button" className={filter === option ? 'receivable-filter--active' : ''} key={option} onClick={() => setFilter(option)}>{option}</button>)}
      </div>
      <div className="receivable-table">
        <div className="receivable-table-head"><span>FACTURE / CLIENT</span><span>ÉCHÉANCE</span><span>TOTAL / RÉGLÉ</span><span>RESTANT</span><span>STATUT</span><span>ACTIONS</span></div>
        {visibleReceivables.map((item) => {
          const remaining = Number(item.amount) - Number(item.paid)
          const lateDays = daysPastDue(item.dueDate)
          return <div className="receivable-table-row" key={item.id}>
            <span className="receivable-client"><strong>{item.id}</strong><small>{item.customer}</small></span>
            <span>{item.dueDate}{lateDays > 0 && item.status !== 'Litige' && <small className="late-label">{lateDays} j de retard</small>}</span>
            <span>{formatMoney(item.amount)}<small>Réglé : {formatMoney(item.paid)}</small></span>
            <strong>{formatMoney(remaining)}</strong>
            <StatusBadge status={item.status} />
            <span className="receivable-actions">
              {remaining > 0 && item.status !== 'Litige' && item.status !== 'Abandonnée' && <>
                {canManageCredit && <button type="button" aria-label={`Saisir un paiement pour ${item.id}`} title="Saisir un paiement" onClick={() => startAction(item, 'payment')}><Wallet /></button>}
                <button type="button" aria-label={`Préparer une relance pour ${item.id}`} title="Préparer une relance WhatsApp" onClick={() => reminderUrl(item)}><MessageCircle /></button>
                {canManageCredit && <button type="button" aria-label={`Signaler un litige pour ${item.id}`} title="Signaler un litige" onClick={() => toggleDispute(item)}><AlertTriangle /></button>}
                {isOwner && <button type="button" aria-label={`Abandonner la créance ${item.id}`} title="Abandonner (propriétaire)" onClick={() => startAction(item, 'writeoff')}><Scale /></button>}
              </>}
              {item.status === 'Litige' && canManageCredit && <button type="button" title="Clôturer le litige" aria-label={`Clôturer le litige ${item.id}`} onClick={() => toggleDispute(item)}><Plus /></button>}
              {remaining <= 0 && <span>—</span>}
            </span>
          </div>
        })}
        {visibleReceivables.length === 0 && <div className="receivable-empty">Aucune créance dans cette catégorie.</div>}
      </div>
      {dialogRecord && action === 'payment' && <Modal title={`Encaisser · ${dialogRecord.id}`} description={`Reste à payer : ${formatMoney(dialogRecord.amount - dialogRecord.paid)} · Imputation à cette facture de démonstration.`} onClose={closeDialog}>
        <form className="form-grid" onSubmit={applyPayment}>
          <label className="form-field form-field--full"><span>Montant reçu (Ar) *</span><input type="number" min="1" max={dialogRecord.amount - dialogRecord.paid} step="1" required value={amount} onChange={(event) => setAmount(event.target.value)} autoFocus /></label>
          <label className="form-field form-field--full"><span>Mode de paiement *</span><select value={method} onChange={(event) => setMethod(event.target.value)}><option>Espèces</option><option>MVola</option><option>Orange Money</option><option>Airtel Money</option><option>Virement</option><option>Chèque</option></select></label>
          {method !== 'Espèces' && <label className="form-field form-field--full"><span>Référence de transaction *</span><input required value={reference} onChange={(event) => setReference(event.target.value)} /></label>}
          <div className="form-actions"><Button type="button" variant="secondary" onClick={closeDialog}>Annuler</Button><Button type="submit">Enregistrer le paiement en démo</Button></div>
        </form>
      </Modal>}
      {dialogRecord && action === 'writeoff' && <Modal title={`Abandonner · ${dialogRecord.id}`} description="Action réservée au propriétaire. L’historique de la créance sera conservé." onClose={closeDialog}>
        <form className="form-grid" onSubmit={applyWriteoff}>
          <div className="writeoff-warning form-field--full"><Scale />Solde concerné : {formatMoney(dialogRecord.amount - dialogRecord.paid)}. Une justification est obligatoire.</div>
          <label className="form-field form-field--full"><span>Motif de l’abandon *</span><textarea rows={3} required value={reason} onChange={(event) => setReason(event.target.value)} /></label>
          <div className="form-actions"><Button type="button" variant="secondary" onClick={closeDialog}>Annuler</Button><Button type="submit" variant="danger">Confirmer l’abandon en démo</Button></div>
        </form>
      </Modal>}
    </div>
  )
}
