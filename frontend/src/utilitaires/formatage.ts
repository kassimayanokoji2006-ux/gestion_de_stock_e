export function formaterArgent(valeur: number | string) {
  const montant = Number(valeur)
  if (!Number.isFinite(montant)) return '—'
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(montant)} Ar`
}

export function formaterQuantite(valeur: number | string) {
  const quantite = Number(valeur)
  if (!Number.isFinite(quantite)) return '—'
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 }).format(quantite)
}

export function formaterDateEtHeure(valeur: string | Date) {
  const date = valeur instanceof Date ? valeur : new Date(valeur)
  if (Number.isNaN(date.getTime())) return null
  const options = { timeZone: 'Indian/Antananarivo' }
  return {
    date: new Intl.DateTimeFormat('fr-FR', {
      ...options,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(date),
    heure: new Intl.DateTimeFormat('fr-FR', {
      ...options,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(date),
  }
}

export function formaterDate(date: Date) {
  return new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'medium',
    timeZone: 'Indian/Antananarivo',
  }).format(date)
}
