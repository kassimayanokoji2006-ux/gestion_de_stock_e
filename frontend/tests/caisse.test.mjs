import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  calculerMontantTheorique,
  dateLocaleISO,
  mapperMouvementCaisse,
  mapperSessionCaisse,
  montantEspecesVente,
} from '../src/services/caisse.ts'
import { formaterArgent, formaterDateEtHeure, formaterQuantite } from '../src/utilitaires/formatage.ts'

test('formats Ariary values and quantities without unnecessary decimals', () => {
  const normaliserEspaces = (valeur) => valeur.replace(/\s/g, ' ')
  assert.equal(normaliserEspaces(formaterArgent('15000.000000')), '15 000 Ar')
  assert.equal(formaterQuantite('1.000000'), '1')
  assert.equal(formaterQuantite('0.250'), '0,25')
})

test('formats sale date and time using Madagascar local time', () => {
  assert.deepEqual(formaterDateEtHeure('2026-11-29T08:48:00.000Z'), {
    date: '29/11/2026',
    heure: '11:48',
  })
})

test('calculates the expected balance from cash sales and all movement types', () => {
  assert.equal(calculerMontantTheorique(100000, 25000, [
    { type: 'Entrée', amount: 5000 },
    { type: 'Dépense', amount: 3000 },
    { type: 'Retrait', amount: 10000 },
  ]), 117000)
})

test('counts only the cash portion of a sale', () => {
  assert.equal(montantEspecesVente({ total: 50000, method: 'MVola' }), 0)
  assert.equal(montantEspecesVente({ total: 50000, method: 'Carte bancaire' }), 0)
  assert.equal(montantEspecesVente({ total: 50000, method: 'Espèces' }), 50000)
  assert.equal(montantEspecesVente({ total: 50000, method: 'Paiement mixte', cashAmount: 12000 }), 12000)
})

test('maps server cash sessions for shared-device use', () => {
  const session = mapperSessionCaisse({
    id: 12,
    store: 4,
    store_name: 'Magasin A',
    opened_by: 7,
    opened_by_name: 'Caissier',
    opened_at: '2026-11-27T06:00:00.000Z',
    opening_amount: '10000.00',
    opening_note: 'Ouverture du matin',
    status: 'open',
  }, new Map())

  assert.equal(session.id, '12')
  assert.equal(session.store, 'Magasin A')
  assert.equal(session.storeId, '4')
  assert.equal(session.cashier, 'Caissier')
  assert.equal(session.openingAmount, 10000)
  assert.equal(session.openingComment, 'Ouverture du matin')
})

test('maps expenses and withdrawals from shared cash movements', () => {
  const base = {
    id: 27,
    cash_session: 12,
    amount: '3000.00',
    reason: 'Petite dépense',
    occurred_at: '2026-11-27T06:10:00.000Z',
  }
  assert.equal(mapperMouvementCaisse({ ...base, movement_type: 'expense' }).type, 'Dépense')
  assert.equal(mapperMouvementCaisse({ ...base, movement_type: 'withdraw' }).type, 'Retrait')
})

test('formats a local calendar date without converting it to UTC', () => {
  const date = new Date(2026, 10, 27, 23, 30)
  assert.equal(dateLocaleISO(date), '2026-11-27')
})
