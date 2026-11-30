export type TypeMouvementCaisse = 'Entrée' | 'Dépense' | 'Retrait'
export type StatutSessionCaisse = 'open' | 'closed'

export type SessionCaisse = {
  id: string
  store: string
  storeId: string
  cashierId: string
  cashier: string
  openedAt: string
  isCurrentDay?: boolean
  openingAmount: number
  openingComment: string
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

type MouvementCalcul = Pick<MouvementCaissePersistant, 'type' | 'amount'>
type VenteCaisse = { [cle: string]: unknown }

function lireNombreApi(record: Record<string, unknown>, key: string): number
function lireNombreApi(record: Record<string, unknown>, key: string, optional: true): number | undefined
function lireNombreApi(record: Record<string, unknown>, key: string, optional = false): number | undefined {
  const value = record[key]
  if (optional && (value === null || value === undefined || value === '')) return undefined
  const number = Number(value)
  if (!Number.isFinite(number)) throw new Error(`Valeur de caisse invalide : ${key}.`)
  return number
}

export function mapperSessionCaisse(record: Record<string, unknown>, storeNames: Map<number, string>): SessionCaisse {
  if (record.status !== 'open' && record.status !== 'closed') throw new Error('Statut de session de caisse invalide.')
  const storeId = String(record.store ?? '')
  const id = String(record.id ?? '')
  const openedAt = String(record.opened_at ?? '')
  if (!id || !storeId || !openedAt) throw new Error('Session de caisse incomplète reçue du serveur.')

  const countedAmount = lireNombreApi(record, 'counted_amount', true)
  const expectedAmount = lireNombreApi(record, 'expected_amount', true)
  const difference = lireNombreApi(record, 'variance_amount', true)
  return {
    id,
    storeId,
    store: String(record.store_name ?? storeNames.get(Number(storeId)) ?? storeId),
    cashierId: String(record.opened_by ?? ''),
    cashier: String(record.opened_by_name ?? ''),
    openedAt,
    ...(typeof record.is_current_day === 'boolean' ? { isCurrentDay: record.is_current_day } : {}),
    openingAmount: lireNombreApi(record, 'opening_amount'),
    openingComment: String(record.opening_note ?? ''),
    status: record.status,
    ...(record.closed_at ? { closedAt: String(record.closed_at) } : {}),
    ...(countedAmount === undefined ? {} : { countedAmount }),
    ...(expectedAmount === undefined ? {} : { expectedAmount }),
    ...(difference === undefined ? {} : { difference }),
    ...(record.closing_note ? { closingReason: String(record.closing_note) } : {}),
  }
}

export function mapperMouvementCaisse(record: Record<string, unknown>): MouvementCaissePersistant {
  const movementTypes: Record<string, TypeMouvementCaisse> = {
    in: 'Entrée',
    out: 'Dépense',
    expense: 'Dépense',
    withdraw: 'Retrait',
  }
  const id = String(record.id ?? '')
  const sessionId = String(record.cash_session ?? '')
  const type = movementTypes[String(record.movement_type ?? '')]
  const occurredAt = String(record.occurred_at ?? '')
  if (!id || !sessionId || !type || !occurredAt) throw new Error('Mouvement de caisse invalide reçu du serveur.')
  return {
    id,
    sessionId,
    type,
    amount: lireNombreApi(record, 'amount'),
    reason: String(record.reason ?? ''),
    occurredAt,
    reference: `MVT-${id}`,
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
  return session.isCurrentDay ?? dateLocaleISO(new Date(session.openedAt)) === dateLocaleISO(date)
}
