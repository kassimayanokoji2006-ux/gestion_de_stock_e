import { useMemo, useState } from 'react'
import { BadgeCheck, CircleAlert, CreditCard } from 'lucide-react'
import Button from '../../components/common/Button'
import DataTable from '../../components/common/DataTable'
import PageHeading from '../../components/common/PageHeading'
import StatCard from '../../components/common/StatCard'
import { useApp } from '../../contexts/useApp'
import type { DemoRecord } from '../../types'
import { formatMoney } from '../../utils/format'
import './Payments.css'

const columns = [
  { key: 'id', label: 'Référence' },
  { key: 'party', label: 'Tiers' },
  { key: 'method', label: 'Mode' },
  { key: 'reference', label: 'Réf. transaction' },
  { key: 'amount', label: 'Montant' },
  { key: 'date', label: 'Date' },
  { key: 'status', label: 'Statut' },
]

export default function Payments() {
  const { resources, updateRecord, notify } = useApp()
  const [filter, setFilter] = useState('Tous')
  const pending = resources.payments.filter((payment) => payment.status === 'À vérifier')
  const visible = useMemo(() => resources.payments.filter((payment) => (
    filter === 'Tous' || (filter === 'À vérifier' ? payment.status === 'À vérifier' : payment.status === 'Confirmé')
  )), [resources.payments, filter])

  function verifyPayment(payment: DemoRecord) {
    updateRecord('payments', { ...payment, status: 'Confirmé', verifiedBy: 'Rado R.' })
    notify('Paiement confirmé en démo', `${String(payment.reference)} a été marqué comme reçu localement.`, 'success')
  }

  return (
    <div className="payments-page">
      <PageHeading eyebrow="Encaissements & règlements" title="Paiements" description="Vérifiez les règlements mobiles et bancaires et consultez les paiements associés aux opérations." />
      <div className="payments-demo-banner"><span className="demo-dot" /> Les références sont des exemples. Aucun transfert, encaissement ou rapprochement réel n’a lieu.</div>
      <section className="stats-grid payments-stats">
        <StatCard label="Paiements de démonstration" value={String(resources.payments.length)} detail="Tous modes de règlement" icon={CreditCard} tone="blue" />
        <StatCard label="À vérifier" value={String(pending.length)} detail="Confirmation manuelle requise" icon={CircleAlert} tone="amber" />
        <StatCard label="Confirmé (exemples)" value={formatMoney(resources.payments.filter((item) => item.status === 'Confirmé').reduce((sum, item) => sum + Number(item.amount), 0))} detail="Montants indicatifs" icon={BadgeCheck} tone="green" />
      </section>
      {pending.length > 0 && <section className="payment-verification">
        <div><strong>Règlements en attente de confirmation</strong><span>Confirmez uniquement après vérification auprès de l’opérateur ou de la banque.</span></div>
        {pending.map((payment) => <div className="payment-verification-row" key={payment.id}>
          <span><b>{String(payment.party)}</b><small>{String(payment.method)} · {String(payment.reference)} · {formatMoney(Number(payment.amount))}</small></span>
          <Button size="small" variant="secondary" onClick={() => verifyPayment(payment)}>Marquer confirmé en démo</Button>
        </div>)}
      </section>}
      <div className="payments-filters" role="group" aria-label="Filtrer les paiements">
        {['Tous', 'À vérifier', 'Confirmé'].map((option) => <button type="button" className={filter === option ? 'payments-filter--active' : ''} key={option} onClick={() => setFilter(option)}>{option}</button>)}
      </div>
      <DataTable columns={columns} rows={visible} />
    </div>
  )
}
