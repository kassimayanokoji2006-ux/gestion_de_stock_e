import { useMemo, useState, type FormEvent } from 'react'
import { AlertTriangle, MessageCircle, Plus, Scale, Wallet } from 'lucide-react'
import Bouton from '../../composants/commun/Bouton'
import FenetreModale from '../../composants/commun/FenetreModale'
import TitrePage from '../../composants/commun/TitrePage'
import BadgeStatut from '../../composants/commun/BadgeStatut'
import { useApp } from '../../contextes/utiliserApplication'
import type { EnregistrementDemo } from '../../types'
import { formaterArgent } from '../../utilitaires/formatage'
import './Creances.css'

type Creance = EnregistrementDemo & {
  id: string
  customer: string
  dueDate: string
  amount: number
  paid: number
  status: string
}

function daysPastDu(date: string) {
  const [day, month, year] = date.split('/').map(Number)
  if (!day || !month || !year) return 0
  const du = new Date(year, month - 1, day)
  const aujourdhui = new Date(2026, 10, 4)
  return Math.floor((aujourdhui.getTime() - du.getTime()) / 86400000)
}

export default function Creances() {
  const { resources, addRecord, updateRecord, notify, hasPermission, isOwner } = useApp()
  const [filter, setFilter] = useState('Toutes')
  const [dialogRecord, setDialogRecord] = useState<Creance | null>(null)
  const [action, setAction] = useState<'payment' | 'writeoff' | 'dispute' | null>(null)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('Espèces')
  const [reference, setReference] = useState('')
  const [reason, setReason] = useState('')

  const receivables = resources.receivables as Creance[]
  const peutGererCredit = isOwner || hasPermission('Gérer clients et crédit')
  const ouvrirReceivables = receivables.filter((article) => article.status !== 'Litige' && article.status !== 'Abandonnée' && article.paid < article.amount)
  const retardTotal = ouvrirReceivables.filter((article) => daysPastDu(article.dueDate) > 0).reduce((sum, article) => sum + article.amount - article.paid, 0)
  const outstandingTotal = ouvrirReceivables.reduce((sum, article) => sum + article.amount - article.paid, 0)

  const visibleReceivables = useMemo(() => receivables.filter((article) => {
    const retardDays = daysPastDu(article.dueDate)
    if (filter === 'En retard') return retardDays > 0 && article.status !== 'Litige'
    if (filter === '0 à 30 jours') return retardDays >= 0 && retardDays <= 30
    if (filter === '31 à 60 jours') return retardDays >= 31 && retardDays <= 60
    if (filter === 'Plus de 60 jours') return retardDays > 60
    if (filter === 'Litiges') return article.status === 'Litige'
    return true
  }), [receivables, filter])

  function debutAction(creance: Creance, suivantAction: 'payment' | 'writeoff' | 'dispute') {
    setDialogRecord(creance)
    setAction(suivantAction)
    setAmount('')
    setReference('')
    setReason('')
  }

  function appliquerPaiement(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault()
    if (!peutGererCredit) {
      notify('Permission insuffisante', 'Votre compte peut consulter les créances, mais pas enregistrer un paiement.', 'error')
      return
    }
    if (!dialogRecord) return
    const paiementMontant = Number(amount)
    const restant = dialogRecord.amount - dialogRecord.paid
    const requiresReference = ['MVola', 'Orange Money', 'Airtel Money', 'Virement', 'Chèque'].includes(method)
    if (!Number.isInteger(paiementMontant) || paiementMontant <= 0 || paiementMontant > restant) {
      notify('Montant invalide', `Saisissez un montant entier entre 1 et ${formaterArgent(restant)}.`, 'error')
      return
    }
    if (requiresReference && !reference.trim()) {
      notify('Référence requise', 'Saisissez la référence du paiement mobile ou bancaire.', 'error')
      return
    }
    if (reference && resources.payments.some((paiement) => paiement.reference === reference.trim())) {
      notify('Référence déjà utilisée', 'Cette référence figure déjà dans les paiements.', 'error')
      return
    }
    const suivantPaye = dialogRecord.paid + paiementMontant
    updateRecord('receivables', { ...dialogRecord, paid: suivantPaye, status: suivantPaye >= dialogRecord.amount ? 'Réglée' : 'En cours' })
    const client = resources.customers.find((article) => article.name === dialogRecord.customer)
    if (client) updateRecord('customers', { ...client, balance: Math.max(0, Number(client.balance) - paiementMontant) })
    addRecord('payments', {
      id: `PAY-${String(resources.payments.length + 1).padStart(3, '0')}`,
      party: dialogRecord.customer,
      method,
      reference: reference.trim() || '—',
      amount: paiementMontant,
      date: new Intl.DateTimeFormat('fr-FR').format(new Date()),
      status: ['MVola', 'Orange Money', 'Airtel Money'].includes(method) ? 'À vérifier' : 'Confirmé',
    })
    addRecord('activity', {
      id: `ACT-${String(resources.activity.length + 1).padStart(3, '0')}`,
      actor: 'Rado R.',
      action: 'Paiement reçu',
      detail: `${dialogRecord.customer} · ${formaterArgent(paiementMontant)} · ${dialogRecord.id}`,
      date: new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date()),
      status: 'Traçable',
    })
    fermerDialog()
    notify('Paiement partiel enregistré', `${formaterArgent(paiementMontant)} imputés à ${dialogRecord.id} dans cette session.`, 'success')
  }

  function appliquerRadiation(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault()
    if (!isOwner) {
      notify('Action réservée au propriétaire', 'Seul le propriétaire peut abandonner une créance.', 'error')
      return
    }
    if (!dialogRecord || !reason.trim()) return
    if (!window.confirm(`Confirmer l’abandon local du solde de ${formaterArgent(dialogRecord.amount - dialogRecord.paid)} pour ${dialogRecord.customer} ?`)) return
    const solde = Number(dialogRecord.amount) - Number(dialogRecord.paid)
    updateRecord('receivables', { ...dialogRecord, status: 'Abandonnée' })
    const client = resources.customers.find((article) => article.name === dialogRecord.customer)
    if (client) updateRecord('customers', { ...client, balance: Math.max(0, Number(client.balance) - solde) })
    addRecord('activity', {
      id: `ACT-${String(resources.activity.length + 1).padStart(3, '0')}`,
      actor: 'Rado R.',
      action: 'Abandon de créance',
      detail: `${dialogRecord.id} · ${reason.trim()}`,
      date: new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date()),
      status: 'Traçable',
    })
    fermerDialog()
    notify('Abandon enregistré', 'La créance est conservée et marquée comme abandonnée dans cette session.', 'success')
  }

  function toggleDispute(creance: Creance) {
    if (!peutGererCredit) {
      notify('Permission insuffisante', 'Votre compte ne peut pas modifier le statut des créances.', 'error')
      return
    }
    const statut = creance.status === 'Litige' ? 'En cours' : 'Litige'
    updateRecord('receivables', { ...creance, statut })
    notify(statut === 'Litige' ? 'Créance mise en litige' : 'Litige clôturé', 'La modification est conservée dans cette session.', 'success')
  }

  function fermerDialog() {
    setDialogRecord(null)
    setAction(null)
  }

  function reminderUrl(creance: Creance) {
    const client = resources.customers.find((article) => article.name === creance.customer)
    const telephone = String(client?.phone ?? '').replace(/\D/g, '')
    if (!telephone) {
      notify('Téléphone indisponible', 'Ajoutez un numéro au client avant de préparer une relance.', 'error')
      return
    }
    const restant = creance.amount - creance.paid
    const texte = `Bonjour ${creance.customer}, nous vous rappelons que la facture ${creance.id} de ${formaterArgent(restant)} est à régler. Merci.`
    window.open(`https://wa.me/${telephone}?text=${encodeURIComponent(texte)}`, '_blank', 'noopener,noreferrer')
  }

  return (
    <div className="receivables-page">
      <TitrePage eyebrow="Suivi du crédit" title="Dettes & créances" description="Suivez les échéances, imputez les règlements et préparez les relances clients." />
      <section className="receivable-summary">
        <article><span>Créances ouvertes</span><strong>{formaterArgent(outstandingTotal)}</strong><small>{ouvrirReceivables.length} facture(s) non soldée(s)</small></article>
        <article className="receivable-summary--late"><span>Montant en retard</span><strong>{formaterArgent(retardTotal)}</strong><small>{ouvrirReceivables.filter((article) => daysPastDu(article.dueDate) > 0).length} facture(s) échue(s)</small></article>
        <article><span>Solde fournisseur</span><strong>{formaterArgent(resources.suppliers.reduce((sum, article) => sum + Number(article.balance), 0))}</strong><small>Solde total des fournisseurs</small></article>
      </section>
      <div className="receivable-filters" role="group" aria-label="Filtrer les créances">
        {['Toutes', 'En retard', '0 à 30 jours', '31 à 60 jours', 'Plus de 60 jours', 'Litiges'].map((option) => <button type="button" className={filter === option ? 'receivable-filter--active' : ''} key={option} onClick={() => setFilter(option)}>{option}</button>)}
      </div>
      <div className="receivable-table">
        <div className="receivable-table-head"><span>FACTURE / CLIENT</span><span>ÉCHÉANCE</span><span>TOTAL / RÉGLÉ</span><span>RESTANT</span><span>STATUT</span><span>ACTIONS</span></div>
        {visibleReceivables.map((article) => {
          const restant = Number(article.amount) - Number(article.paid)
          const retardDays = daysPastDu(article.dueDate)
          return <div className="receivable-table-row" key={article.id}>
            <span className="receivable-client"><strong>{article.id}</strong><small>{article.customer}</small></span>
            <span>{article.dueDate}{retardDays > 0 && article.status !== 'Litige' && <small className="late-label">{retardDays} j de retard</small>}</span>
            <span>{formaterArgent(article.amount)}<small>Réglé : {formaterArgent(article.paid)}</small></span>
            <strong>{formaterArgent(restant)}</strong>
            <BadgeStatut status={article.status} />
            <span className="receivable-actions">
              {restant > 0 && article.status !== 'Litige' && article.status !== 'Abandonnée' && <>
                {peutGererCredit && <button type="button" aria-label={`Saisir un paiement pour ${article.id}`} title="Saisir un paiement" onClick={() => debutAction(article, 'payment')}><Wallet /></button>}
                <button type="button" aria-label={`Préparer une relance pour ${article.id}`} title="Préparer une relance WhatsApp" onClick={() => reminderUrl(article)}><MessageCircle /></button>
                {peutGererCredit && <button type="button" aria-label={`Signaler un litige pour ${article.id}`} title="Signaler un litige" onClick={() => toggleDispute(article)}><AlertTriangle /></button>}
                {isOwner && <button type="button" aria-label={`Abandonner la créance ${article.id}`} title="Abandonner (propriétaire)" onClick={() => debutAction(article, 'writeoff')}><Scale /></button>}
              </>}
              {article.status === 'Litige' && peutGererCredit && <button type="button" title="Clôturer le litige" aria-label={`Clôturer le litige ${article.id}`} onClick={() => toggleDispute(article)}><Plus /></button>}
              {restant <= 0 && <span>—</span>}
            </span>
          </div>
        })}
        {visibleReceivables.length === 0 && <div className="receivable-empty">Aucune créance dans cette catégorie.</div>}
      </div>
      {dialogRecord && action === 'payment' && <FenetreModale title={`Encaisser · ${dialogRecord.id}`} description={`Reste à payer : ${formaterArgent(dialogRecord.amount - dialogRecord.paid)} · Imputation à cette facture.`} onClose={fermerDialog}>
        <form className="form-grid" onSubmit={appliquerPaiement}>
          <label className="form-field form-field--full"><span>Montant reçu (Ar) *</span><input type="number" min="1" max={dialogRecord.amount - dialogRecord.paid} step="1" required value={amount} onChange={(evenement) => setAmount(evenement.target.value)} autoFocus /></label>
          <label className="form-field form-field--full"><span>Mode de paiement *</span><select value={method} onChange={(evenement) => setMethod(evenement.target.value)}><option>Espèces</option><option>MVola</option><option>Orange Money</option><option>Airtel Money</option><option>Virement</option><option>Chèque</option></select></label>
          {method !== 'Espèces' && <label className="form-field form-field--full"><span>Référence de transaction *</span><input required value={reference} onChange={(evenement) => setReference(evenement.target.value)} /></label>}
          <div className="form-actions"><Bouton type="button" variant="secondary" onClick={fermerDialog}>Annuler</Bouton><Bouton type="submit">Enregistrer le paiement</Bouton></div>
        </form>
      </FenetreModale>}
      {dialogRecord && action === 'writeoff' && <FenetreModale title={`Abandonner · ${dialogRecord.id}`} description="Action réservée au propriétaire. L’historique de la créance sera conservé." onClose={fermerDialog}>
        <form className="form-grid" onSubmit={appliquerRadiation}>
          <div className="writeoff-warning form-field--full"><Scale />Solde concerné : {formaterArgent(dialogRecord.amount - dialogRecord.paid)}. Une justification est obligatoire.</div>
          <label className="form-field form-field--full"><span>Motif de l’abandon *</span><textarea rows={3} required value={reason} onChange={(evenement) => setReason(evenement.target.value)} /></label>
          <div className="form-actions"><Bouton type="button" variant="secondary" onClick={fermerDialog}>Annuler</Bouton><Bouton type="submit" variant="danger">Confirmer l’abandon</Bouton></div>
        </form>
      </FenetreModale>}
    </div>
  )
}
