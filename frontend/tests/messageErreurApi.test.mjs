import assert from 'node:assert/strict'
import test from 'node:test'
import { messageErreurApi } from '../src/utilitaires/messageErreurApi.ts'

test('prefers the detail returned by the API over the generic Axios message', () => {
  const error = Object.assign(new Error('Request failed with status code 409'), {
    isAxiosError: true,
    response: { data: { detail: 'Une session de caisse est déjà ouverte pour ce magasin.' } },
  })

  assert.equal(
    messageErreurApi(error, 'La session n’a pas pu être ouverte.'),
    'Une session de caisse est déjà ouverte pour ce magasin.',
  )
})

test('shows field-level messages returned by the API', () => {
  const error = Object.assign(new Error('Request failed with status code 400'), {
    isAxiosError: true,
    response: { data: { cash_session: 'Ouvrez une session de caisse avant un règlement fournisseur en espèces.' } },
  })

  assert.equal(
    messageErreurApi(error, 'La réception a échoué.'),
    'Ouvrez une session de caisse avant un règlement fournisseur en espèces.',
  )
})

test('uses the fallback when the error has no useful message', () => {
  assert.equal(messageErreurApi(null, 'La session n’a pas pu être ouverte.'), 'La session n’a pas pu être ouverte.')
})
