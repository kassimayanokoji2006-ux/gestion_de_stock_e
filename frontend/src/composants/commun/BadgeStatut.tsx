const tonByStatut: Record<string, string> = {
  'Actif': 'success',
  'À jour': 'success',
  'Confirmé': 'success',
  'Validé': 'success',
  'Validée': 'success',
  'Réglée': 'success',
  'Payée': 'success',
  'Réceptionné': 'success',
  'Traçable': 'neutral',
  'Reçu': 'success',
  'Non lue': 'info',
  'Stock bas': 'warning',
  'En attente': 'warning',
  'En cours': 'warning',
  'En transit': 'info',
  'Litige': 'warning',
  'À traiter': 'warning',
  'Partiel': 'info',
  'À vérifier': 'warning',
  'À valider': 'warning',
  'À payer': 'warning',
  'Rupture': 'danger',
  'En retard': 'danger',
  'Inactif': 'neutral',
  'Lue': 'neutral',
  'Annulée': 'danger',
  'Abandonnée': 'neutral',
}

export default function BadgeStatut({ status }: { status: string }) {
  const ton = tonByStatut[status] ?? 'neutral'
  return <span className={`status-badge status-badge--${ton}`}>{status}</span>
}
