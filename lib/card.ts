// The Citizen Card: its published names, its application form, and the credential made from them. The URLs are
// identifiers (docs/phase-4-contracts.md in utopia-world): the same whatever host the site runs on, and never reused
// for a changed file. The files are in vocab/.
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { type StatusEntry, VC_V2 } from '@cognitive-proof/didcomm-kit'
import { createShapeCheck } from '@cognitive-proof/didcomm-kit/shacl'

import type { CardClaims } from './db'

const HOST = 'https://citizens.utopia-world.dev'
export const CONTEXT_URL = `${HOST}/contexts/CitizenCard/v1.jsonld`
export const FULL_SHAPE_URL = `${HOST}/shapes/CitizenCard/v1-full.ttl`
export const PRESENTATION_SHAPE_URL = `${HOST}/shapes/CitizenCard/v1-presentation.ttl`
export const CREDENTIAL_TYPE_ID = `${HOST}/credentials/CitizenCard/v1`
export const AUTHORITY = 'did:web:citizenship-registry.utopia-world.dev'

const file = (name: string) => path.resolve(process.cwd(), 'vocab', name)
/** Published files by URL. */
export const PUBLISHED: Record<string, { file: string; type: string }> = {
  [CONTEXT_URL]: { file: file('CitizenCard-v1.jsonld'), type: 'application/ld+json' },
  [FULL_SHAPE_URL]: { file: file('CitizenCard-v1-full.ttl'), type: 'text/turtle' },
  [PRESENTATION_SHAPE_URL]: { file: file('CitizenCard-v1-presentation.ttl'), type: 'text/turtle' },
}
export const contexts = { [CONTEXT_URL]: JSON.parse(readFileSync(PUBLISHED[CONTEXT_URL]!.file, 'utf8')) as unknown }
/** The `full` shape, checked just before signing. */
export const checkCard = createShapeCheck({ shape: readFileSync(PUBLISHED[FULL_SHAPE_URL]!.file, 'utf8'), contexts })

export type Application = Pick<CardClaims, 'given_name' | 'family_name' | 'birth_date' | 'portrait'>

const YEARS = 5
const day = (date: Date) => date.toISOString().slice(0, 10)
const MAX_PORTRAIT = 60_000

/** An application as the form sends it, checked. Throws with a message for the applicant. */
export function readApplication(body: Record<string, unknown>): Application {
  const text = (key: string, label: string, max = 100) => {
    const value = typeof body[key] === 'string' ? (body[key] as string).normalize('NFC').trim() : ''
    if (!value) throw new Error(`${label} is required`)
    if (value.length > max) throw new Error(`${label} is too long`)
    if (/\p{Cc}/u.test(value)) throw new Error(`${label} has characters we can't print`)
    return value
  }
  const birthDate = text('birth_date', 'Date of birth', 10)
  const parsed = new Date(`${birthDate}T00:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || Number.isNaN(parsed.getTime()) || day(parsed) !== birthDate) throw new Error('Date of birth must be a date')
  if (parsed > new Date()) throw new Error('Date of birth is in the future')
  if (parsed < new Date('1900-01-01')) throw new Error('Date of birth is before 1900')
  const portrait = typeof body.portrait === 'string' ? body.portrait : ''
  if (!portrait) throw new Error('A photo is required')
  if (portrait.length > MAX_PORTRAIT) throw new Error('The photo is too large')
  const base64 = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+=*)$/.exec(portrait)?.[1]
  // JPEG's first bytes: what a wallet will be asked to show really is one
  if (!base64 || !Buffer.from(base64, 'base64').subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) throw new Error('The photo must be a JPEG')
  return { given_name: text('given_name', 'Given names'), family_name: text('family_name', 'Surname'), birth_date: birthDate, portrait }
}

/** The claims of a card issued now: valid five years, to the day before its anniversary. */
export function claimsFor(application: Application, citizenNumber: string, now = new Date()): CardClaims {
  const expires = new Date(now)
  expires.setUTCFullYear(expires.getUTCFullYear() + YEARS)
  expires.setUTCDate(expires.getUTCDate() - 1)
  return {
    citizen_number: citizenNumber,
    ...application,
    issue_date: day(now),
    expiry_date: day(expires),
    issuing_authority: 'Utopia Citizenship Office',
    issuing_country: 'UT',
    self_declared: true,
  }
}

/** The credential to offer. The wallet's DID is added as credentialSubject.id when it asks for it. */
export function cardCredential(issuer: string, claims: CardClaims, status: StatusEntry, now = new Date()) {
  return {
    '@context': [VC_V2, CONTEXT_URL],
    type: ['VerifiableCredential', 'CitizenCardCredential'],
    issuer,
    validFrom: `${now.toISOString().slice(0, 19)}Z`,
    validUntil: `${claims.expiry_date}T23:59:59Z`,
    credentialStatus: status,
    credentialSubject: claims,
  }
}
