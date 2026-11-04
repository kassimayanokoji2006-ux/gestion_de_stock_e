export function formatMoney(value: number) {
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Math.round(value))} Ar`
}

export function formatDate(date: Date) {
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(date)
}
