import { readFileSync } from 'node:fs'

import { expect, test } from 'vitest'

import { cardCredential, checkCard, claimsFor, readApplication } from '../lib/card'

const portrait = `data:image/jpeg;base64,${readFileSync('public/portraits/female.jpg').toString('base64')}`
const form = { given_name: ' Ada ', family_name: 'Starling', birth_date: '1990-01-31', portrait }
const status = {
  id: 'https://citizens.utopia-world.dev/status/1#7',
  type: 'BitstringStatusListEntry',
  statusPurpose: 'revocation',
  statusListIndex: '7',
  statusListCredential: 'https://citizens.utopia-world.dev/status/1',
} as const

test('an application is checked', () => {
  expect(readApplication(form)).toEqual({ ...form, given_name: 'Ada' })
  for (const [change, message] of [
    [{ given_name: ' ' }, /Given names is required/],
    [{ family_name: 'x'.repeat(101) }, /too long/],
    [{ birth_date: '1990-02-31' }, /must be a date/],
    [{ birth_date: '2999-01-01' }, /in the future/],
    [{ birth_date: '1700-01-01' }, /before 1900/],
    [{ portrait: '' }, /photo is required/],
    [{ portrait: 'data:image/jpeg;base64,AAAA' }, /must be a JPEG/],
    [{ portrait: 'data:image/svg+xml;base64,/9j/' }, /must be a JPEG/],
    [{ portrait: `data:image/jpeg;base64,/9j/${'A'.repeat(60_000)}` }, /too large/],
  ] as const) {
    expect(() => readApplication({ ...form, ...change })).toThrow(message)
  }
})

test('a card is valid for five years, to the day before its anniversary', () => {
  const claims = claimsFor(readApplication(form), 'UT-12345678', new Date('2026-12-22T10:00:00Z'))
  expect(claims).toMatchObject({ issue_date: '2026-12-22', expiry_date: '2031-12-21', self_declared: true })
})

test('the full shape passes a real card, and refuses one with anything missing or wrong', async () => {
  const claims = claimsFor(readApplication(form), 'UT-12345678')
  const card = (change: object = {}) => {
    const credential = cardCredential('did:web:citizens.utopia-world.dev', claims, status)
    return { ...credential, credentialSubject: { id: 'did:key:z6MkhaXgBZDvotDkL5257faiztiGiC2QtKLGpbnnEGta2doK', ...claims, ...change } }
  }
  await checkCard(card())
  for (const key of Object.keys(claims)) await expect(checkCard(card({ [key]: undefined })), key).rejects.toThrow(/does not conform/)
  await expect(checkCard(card({ citizen_number: 'UT-1' }))).rejects.toThrow(/does not conform/)
  await expect(checkCard(card({ self_declared: false }))).rejects.toThrow(/does not conform/)
  await expect(checkCard(card({ id: 'did:web:someone.example' }))).rejects.toThrow(/does not conform/)
})
