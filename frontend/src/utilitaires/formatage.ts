export function formaterArgent(valeur: number) {
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Math.round(valeur))} Ar`
}

export function formaterDate(date: Date) {
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(date)
}
