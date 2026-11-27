export type LigneTransfertCentral = { product: number | string; quantity: number | string }

export function erreurValidationTransfertCentral(
  destinationStore: string,
  reason: string,
  lines: LigneTransfertCentral[],
  availableByProduct: ReadonlyMap<string, number>,
  canValidate: boolean,
) {
  if (!canValidate) return 'La permission de validation est nécessaire.'
  if (!destinationStore) return 'Choisis un magasin destinataire.'
  if (!reason.trim()) return 'Indique le motif du transfert.'
  if (lines.length === 0 || lines.some((line) => !line.product || !Number.isFinite(Number(line.quantity)) || Number(line.quantity) <= 0)) {
    return 'Chaque ligne doit contenir un produit et une quantité positive.'
  }
  if (new Set(lines.map((line) => String(line.product))).size !== lines.length) {
    return 'Un produit ne peut apparaître qu’une fois dans le transfert.'
  }
  if (lines.some((line) => Number(line.quantity) > (availableByProduct.get(String(line.product)) ?? 0))) {
    return 'Une quantité demandée dépasse le stock disponible au dépôt.'
  }
  return null
}
