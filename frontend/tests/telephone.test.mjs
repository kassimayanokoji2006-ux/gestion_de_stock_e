import assert from 'node:assert/strict'
import { test } from 'node:test'
import { estColonneTelephone, formaterTelephone } from '../src/utilitaires/telephone.ts'

test('formats phone numbers as 000 00 000 00 while typing', () => {
  assert.equal(formaterTelephone('0341234567'), '034 12 345 67')
  assert.equal(formaterTelephone('034 12'), '034 12')
})

test('accepts digits only and limits the number to ten digits', () => {
  assert.equal(formaterTelephone('+261 34 12-345 67'), '261 34 123 45')
  assert.equal(formaterTelephone('abc 034x123456789'), '034 12 345 67')
})

test('identifies telephone columns for consistent table display', () => {
  assert.equal(estColonneTelephone('phone'), true)
  assert.equal(estColonneTelephone('contact'), true)
  assert.equal(estColonneTelephone('telephone'), true)
  assert.equal(estColonneTelephone('mobileNumber'), true)
})
