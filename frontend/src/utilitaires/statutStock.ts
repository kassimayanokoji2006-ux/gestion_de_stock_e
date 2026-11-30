export type StatutStock = 'Rupture' | 'Stock bas' | 'Disponible'

export function obtenirStatutStock(quantite: number, seuilReapprovisionnement = 12): StatutStock {
  if (quantite <= 0) return 'Rupture'
  return quantite <= seuilReapprovisionnement ? 'Stock bas' : 'Disponible'
}
