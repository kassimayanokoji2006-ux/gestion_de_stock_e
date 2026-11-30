import assert from 'node:assert/strict'
import test from 'node:test'
import { obtenirStatutStock } from '../src/utilitaires/statutStock.ts'

test('marks zero and negative quantities as out of stock', () => {
  assert.equal(obtenirStatutStock(0), 'Rupture')
  assert.equal(obtenirStatutStock(-1), 'Rupture')
})

test('uses the product reorder level to identify low stock', () => {
  assert.equal(obtenirStatutStock(4, 5), 'Stock bas')
  assert.equal(obtenirStatutStock(5, 5), 'Stock bas')
  assert.equal(obtenirStatutStock(6, 5), 'Disponible')
})
