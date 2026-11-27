import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  CLE_STOCKAGE_CAISSE,
  calculerMontantTheorique,
  dateLocaleISO,
  enregistrerDonneesCaisse,
  lireDonneesCaisse,
  montantEspecesVente,
} from '../src/services/caisse.ts'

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

test('persists and reloads caisse sessions without duplicating sales data', () => {
  const valeurs = new Map()
  const stockage = {
    getItem: (key) => valeurs.get(key) ?? null,
    setItem: (key, value) => valeurs.set(key, value),
  }
  const donnees = {
    sessions: [{
      id: 'session-1',
      store: 'Magasin A',
      cashierId: '4',
      cashier: 'Caissier',
      openedAt: '2026-11-27T06:00:00.000Z',
      openingAmount: 10000,
      openingComment: '',
      saleRefs: ['VTE-1'],
      status: 'open',
    }],
    movements: [],
  }

  enregistrerDonneesCaisse(donnees, stockage)
  assert.deepEqual(lireDonneesCaisse(stockage), donnees)
  assert.equal(valeurs.has(CLE_STOCKAGE_CAISSE), true)
  assert.equal('sales' in lireDonneesCaisse(stockage), false)
})

test('formats a local calendar date without converting it to UTC', () => {
  const date = new Date(2026, 10, 27, 23, 30)
  assert.equal(dateLocaleISO(date), '2026-11-27')
})

test('does not silently replace corrupted local caisse data', () => {
  const stockage = {
    getItem: () => '{',
    setItem: () => assert.fail('invalid data must not be overwritten'),
  }
  assert.throws(() => lireDonneesCaisse(stockage), /illisibles/)
})
