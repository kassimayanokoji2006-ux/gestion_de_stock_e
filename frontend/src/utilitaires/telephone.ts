export function formaterTelephone(valeur: unknown) {
  const chiffres = String(valeur ?? '').replace(/\D/g, '').slice(0, 10)
  const groupes = [chiffres.slice(0, 3), chiffres.slice(3, 5), chiffres.slice(5, 8), chiffres.slice(8, 10)]
  return groupes.filter(Boolean).join(' ')
}

export function estColonneTelephone(cle: string) {
  return /phone|telephone|mobile|contact/i.test(cle)
}
