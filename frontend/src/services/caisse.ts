export type TypeMouvementCaisse = 'Entrée' | 'Dépense' | 'Retrait'
export type StatutSessionCaisse = 'open' | 'closed'

export type SessionCaisse = {
  id: string
  store: string
  cashierId: string
  cashier: string
  openedAt: string
  openingAmount: number
  openingComment: string
  saleRefs: string[]
  status: StatutSessionCaisse
  closedAt?: string
  countedAmount?: number
  expectedAmount?: number
  difference?: number
  closingReason?: string
}

export type MouvementCaissePersistant = {
  id: string
  sessionId: string
  type: TypeMouvementCaisse
  amount: number
  reason: string
  occurredAt: string
  reference: string
}

type StockageCaisse = Pick<Storage, 'getItem' | 'setItem'>
type MouvementCalcul = Pick<MouvementCaissePersistant, 'type' | 'amount'>
type VenteCaisse = { [cle: string]: unknown }

export const CLE_STOCKAGE_CAISSE = 'stockmanager:caisse:v1'

export function creerIdentifiantCaisse(prefixe: string) {
  const suffixe = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
  return `${prefixe}-${suffixe}`
}

function estSessionCaisse(valeur: unknown): valeur is SessionCaisse {
  if (typeof valeur !== 'object' || valeur === null) return false
  const session = valeur as Record<string, unknown>
  return typeof session.id === 'string' &&
    typeof session.store === 'string' &&
    typeof session.cashierId === 'string' &&
    typeof session.cashier === 'string' &&
    typeof session.openedAt === 'string' &&
    typeof session.openingAmount === 'number' &&
    typeof session.openingComment === 'string' &&
    Array.isArray(session.saleRefs) &&
    session.saleRefs.every((reference) => typeof reference === 'string') &&
    (session.status === 'open' || session.status === 'closed') &&
    (session.closedAt === undefined || typeof session.closedAt === 'string') &&
    (session.countedAmount === undefined || typeof session.countedAmount === 'number') &&
    (session.expectedAmount === undefined || typeof session.expectedAmount === 'number') &&
    (session.difference === undefined || typeof session.difference === 'number') &&
    (session.closingReason === undefined || typeof session.closingReason === 'string')
}

function estMouvementCaisse(valeur: unknown): valeur is MouvementCaissePersistant {
  if (typeof valeur !== 'object' || valeur === null) return false
  const mouvement = valeur as Record<string, unknown>
  return typeof mouvement.id === 'string' &&
    typeof mouvement.sessionId === 'string' &&
    (mouvement.type === 'Entrée' || mouvement.type === 'Dépense' || mouvement.type === 'Retrait') &&
    typeof mouvement.amount === 'number' &&
    typeof mouvement.reason === 'string' &&
    typeof mouvement.occurredAt === 'string' &&
    typeof mouvement.reference === 'string'
}

function obtenirStockage(stockage?: StockageCaisse): StockageCaisse | null {
  if (stockage) return stockage
  return typeof window === 'undefined' ? null : window.localStorage
}

export function lireDonneesCaisse(stockage?: StockageCaisse): { sessions: SessionCaisse[]; movements: MouvementCaissePersistant[] } {
  const cible = obtenirStockage(stockage)
  if (!cible) return { sessions: [], movements: [] }
  const valeur = cible.getItem(CLE_STOCKAGE_CAISSE)
  if (!valeur) return { sessions: [], movements: [] }

  let contenu: unknown
  try {
    contenu = JSON.parse(valeur)
  } catch {
    throw new Error('Les données locales de caisse sont illisibles. Elles n’ont pas été remplacées.')
  }
  if (typeof contenu !== 'object' || contenu === null) {
    throw new Error('Les données locales de caisse ne correspondent pas au format attendu.')
  }
  const donnees = contenu as Record<string, unknown>
  if (!Array.isArray(donnees.sessions) || !donnees.sessions.every(estSessionCaisse) ||
      !Array.isArray(donnees.movements) || !donnees.movements.every(estMouvementCaisse)) {
    throw new Error('Les données locales de caisse sont incomplètes ou invalides.')
  }
  return { sessions: donnees.sessions, movements: donnees.movements }
}

export function enregistrerDonneesCaisse(
  donnees: { sessions: SessionCaisse[]; movements: MouvementCaissePersistant[] },
  stockage?: StockageCaisse,
) {
  const cible = obtenirStockage(stockage)
  if (!cible) throw new Error('Le stockage local est indisponible dans cet environnement.')
  try {
    cible.setItem(CLE_STOCKAGE_CAISSE, JSON.stringify(donnees))
  } catch (erreur) {
    throw new Error(erreur instanceof Error
      ? `Impossible de conserver les données de caisse sur cet appareil : ${erreur.message}`
      : 'Impossible de conserver les données de caisse sur cet appareil.', { cause: erreur })
  }
}

export function calculerMontantTheorique(
  fondsInitial: number,
  ventesEspeces: number,
  mouvements: readonly MouvementCalcul[],
) {
  const entrees = mouvements
    .filter((mouvement) => mouvement.type === 'Entrée')
    .reduce((total, mouvement) => total + mouvement.amount, 0)
  const sorties = mouvements
    .filter((mouvement) => mouvement.type !== 'Entrée')
    .reduce((total, mouvement) => total + mouvement.amount, 0)
  return fondsInitial + ventesEspeces + entrees - sorties
}

export function montantEspecesVente(vente: VenteCaisse) {
  if (typeof vente.cashAmount === 'number' && Number.isFinite(vente.cashAmount)) {
    return Math.max(0, vente.cashAmount)
  }
  const mode = String(vente.method ?? '').trim().toLocaleLowerCase('fr')
  return ['espèces', 'especes', 'cash'].includes(mode) ? Math.max(0, Number(vente.total) || 0) : 0
}

export function dateLocaleISO(date: Date) {
  const annee = date.getFullYear()
  const mois = String(date.getMonth() + 1).padStart(2, '0')
  const jour = String(date.getDate()).padStart(2, '0')
  return `${annee}-${mois}-${jour}`
}

export function estSessionDuJour(session: SessionCaisse, date = new Date()) {
  return dateLocaleISO(new Date(session.openedAt)) === dateLocaleISO(date)
}
