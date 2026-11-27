import assert from 'node:assert/strict'
import test from 'node:test'
import { erreurValidationTransfertCentral } from '../src/pages/CentralWarehouse/transferRules.ts'

const available = new Map([['11', 8], ['12', 2.5]])

test('accepts multiple distinct products within central stock', () => {
  assert.equal(erreurValidationTransfertCentral('4', 'Réassort', [
    { product: 11, quantity: '5' },
    { product: 12, quantity: '2.5' },
  ], available, true), null)
})

test('blocks a transfer without its validation permission', () => {
  assert.match(erreurValidationTransfertCentral('4', 'Réassort', [{ product: 11, quantity: 1 }], available, false), /permission/i)
})

test('blocks quantities above the central available stock', () => {
  assert.match(erreurValidationTransfertCentral('4', 'Réassort', [{ product: 11, quantity: 9 }], available, true), /dépasse le stock/i)
})

test('blocks duplicate product lines', () => {
  assert.match(erreurValidationTransfertCentral('4', 'Réassort', [
    { product: 11, quantity: 1 },
    { product: '11', quantity: 2 },
  ], available, true), /une fois/i)
})

test('requires a destination, reason, and positive quantities', () => {
  assert.match(erreurValidationTransfertCentral('', 'Réassort', [{ product: 11, quantity: 1 }], available, true), /magasin/i)
  assert.match(erreurValidationTransfertCentral('4', ' ', [{ product: 11, quantity: 1 }], available, true), /motif/i)
  assert.match(erreurValidationTransfertCentral('4', 'Réassort', [{ product: 11, quantity: 0 }], available, true), /quantité positive/i)
})
