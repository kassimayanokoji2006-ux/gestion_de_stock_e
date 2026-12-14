import { useMemo, useState } from 'react'
import { BadgeCheck, CircleAlert, CreditCard } from 'lucide-react'
import Bouton from '../../composants/commun/Bouton'
import TableauDonnees from '../../composants/commun/TableauDonnees'
import TitrePage from '../../composants/commun/TitrePage'
import CarteStatistique from '../../composants/commun/CarteStatistique'
import { useApp } from '../../contextes/utiliserApplication'
import type { EnregistrementDemo } from '../../types'
import { useNavigate } from 'react-router-dom'
import { formaterArgent } from '../../utilitaires/formatage'
import './Paiements.css'

const columns = [
  { key: 'id', label: 'Référence' },
  { key: 'party', label: 'Tiers' },
  { key: 'method', label: 'Mode' },
  { key: 'reference', label: 'Réf. transaction' },
  { key: 'amount', label: 'Montant' },
  { key: 'date', label: 'Date' },
  { key: 'status', label: 'Statut' },
]

export default function Paiements() {
  const { resources, updateRecord, notify } = useApp()
  const navigate = useNavigate()
  const [filter, setFilter] = useState('Tous')
  const enAttente = resources.payments.filter((paiement) => paiement.status === 'À vérifier')
  const visible = useMemo(() => resources.payments.filter((paiement) => (
    filter === 'Tous' || (filter === 'À vérifier' ? paiement.status === 'À vérifier' : paiement.status === 'Confirmé')
  )), [resources.payments, filter])

  function verifierPaiement(paiement: EnregistrementDemo) {
    updateRecord('payments', { ...paiement, status: 'Confirmé', verifiedBy: 'Rado R.' })
    notify('Confirmation transmise', `${String(paiement.reference)} a été envoyée au serveur.`, 'info')
  }

  return (
    <div className="payments-page">
      <TitrePage eyebrow="Encaissements & règlements" title="Paiements" description="Vérifiez les règlements mobiles et bancaires et consultez les paiements associés aux opérations." />
      <section className="stats-grid payments-stats">
        <CarteStatistique label="Paiements enregistrés" value={String(resources.payments.length)} detail="Tous modes de règlement" icon={CreditCard} tone="blue" />
        <CarteStatistique label="À vérifier" value={String(enAttente.length)} detail="Confirmation manuelle requise" icon={CircleAlert} tone="amber" />
        <CarteStatistique label="Confirmés" value={formaterArgent(resources.payments.filter((article) => article.status === 'Confirmé').reduce((sum, article) => sum + Number(article.amount), 0))} detail="Montants enregistrés" icon={BadgeCheck} tone="green" />
      </section>
      {enAttente.length > 0 && <section className="payment-verification">
        <div><strong>Règlements en attente de confirmation</strong><span>Confirmez uniquement après vérification auprès de l’opérateur ou de la banque.</span></div>
        {enAttente.map((paiement) => <div className="payment-verification-row" key={paiement.id}>
          <span><b>{String(paiement.party)}</b><small>{String(paiement.method)} · {String(paiement.reference)} · {formaterArgent(Number(paiement.amount))}</small></span>
          <Bouton size="small" variant="secondary" onClick={() => verifierPaiement(paiement)}>Marquer comme confirmé</Bouton>
        </div>)}
      </section>}
      <div className="payments-filters" role="group" aria-label="Filtrer les paiements">
        {['Tous', 'À vérifier', 'Confirmé'].map((option) => <button type="button" className={filter === option ? 'payments-filter--active' : ''} key={option} onClick={() => setFilter(option)}>{option}</button>)}
      </div>
      <TableauDonnees columns={columns} rows={visible} onView={(record) => navigate(`/details/payments/${record.id}`, {
        state: {
          record,
          title: `Paiement ${String(record.id)}`,
          description: 'Détails du règlement et de sa vérification.',
          fields: columns,
          backTo: '/payments',
        },
      })} />
    </div>
  )
}
