// The whole office, as its own process: apply, collect the card with the headless wallet, show only the citizen
// number, survive being killed in the middle, revoke. Needs MongoDB (MONGODB_BASE, default 127.0.0.1:27101) and
// openssl; makes and drops a database of its own.
import { type ChildProcess, execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { createAgent, credentialsOf, type PresentationResult, readStatus, type KitAgent, verifyCredential, verifyPresentation } from '@cognitiveproof/didcomm-kit'
import { createWallet, type Wallet } from '@cognitiveproof/didcomm-test-wallet'
import { Ajv2020 } from 'ajv/dist/2020.js'
import express from 'express'
import { MongoClient } from 'mongodb'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'

import { contexts, CREDENTIAL_TYPE_ID } from '../lib/card'

const mongoBase = process.env.MONGODB_BASE ?? 'mongodb://127.0.0.1:27101'
const dbName = `citizens-test-${process.pid}-${Date.now()}`
const dir = mkdtempSync(path.join(tmpdir(), 'citizens-'))
const adminToken = 'office-token-for-tests-only-0123456789'
const portrait = `data:image/jpeg;base64,${readFileSync('public/portraits/female.jpg').toString('base64')}`

const freePort = () =>
  new Promise<number>((resolve) => {
    const server = createServer().listen(0, () => {
      const { port } = server.address() as { port: number }
      server.close(() => resolve(port))
    })
  })

let port: number
let site: string
let office: ChildProcess
let log = ''
async function startOffice() {
  office = spawn('node_modules/.bin/tsx', ['server.ts'], {
    detached: true, // its own process group, so it can be killed whole
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      NODE_ENV: 'development',
      PORT: String(port),
      PUBLIC_URL: site,
      MONGODB_URI: `${mongoBase}/${dbName}`,
      ADMIN_TOKEN: adminToken,
      ISSUER_KEY: path.join(dir, 'key.pem'),
      ISSUER_CERTS: path.join(dir, 'chain.pem'),
    },
  })
  office.stdout!.on('data', (d) => (log += d))
  office.stderr!.on('data', (d) => (log += d))
  const started = office
  for (const deadline = Date.now() + 60_000; ; ) {
    if (await fetch(`${site}/health`).then((r) => r.ok, () => false)) return
    // Next allows one development server per folder, so a running `npm run dev` ends up here
    if (started.exitCode !== null || Date.now() > deadline) throw new Error(`the office did not start (is \`npm run dev\` running?)\n${log.slice(-2000)}`)
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
}
/** No goodbye: as when an instance is lost. */
async function killOffice() {
  const gone = new Promise((resolve) => office.once('exit', resolve))
  process.kill(-office.pid!, 'SIGKILL')
  await gone
}

function makeCertificates() {
  const openssl = (...args: string[]) => execFileSync('openssl', args, { cwd: dir, stdio: 'pipe' })
  openssl('genpkey', '-algorithm', 'EC', '-pkeyopt', 'ec_paramgen_curve:P-256', '-pkeyopt', 'ec_param_enc:named_curve', '-out', 'root.key')
  openssl('req', '-x509', '-new', '-sha256', '-key', 'root.key', '-subj', '/CN=Test Root', '-days', '2', '-out', 'root.pem')
  openssl('genpkey', '-algorithm', 'EC', '-pkeyopt', 'ec_paramgen_curve:P-256', '-pkeyopt', 'ec_param_enc:named_curve', '-out', 'key.pem')
  openssl('req', '-new', '-key', 'key.pem', '-subj', '/CN=Utopia Citizenship Office', '-out', 'leaf.csr')
  openssl('x509', '-req', '-sha256', '-in', 'leaf.csr', '-CA', 'root.pem', '-CAkey', 'root.key', '-CAcreateserial', '-days', '1', '-out', 'leaf.pem')
  execFileSync('sh', ['-c', 'cat leaf.pem root.pem > chain.pem'], { cwd: dir })
}

type Card = { id: string; state: string; invitationUrl: string; claims: Record<string, string> }
async function signUp(name: string) {
  const response = await fetch(`${site}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: site },
    body: JSON.stringify({ email: `${name}@example.com`, password: crypto.randomUUID(), name: 'Citizen' }),
  })
  expect(response.status).toBe(200)
  const cookie = response.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')
  const call = async <T>(url: string, body?: object) => {
    const r = await fetch(site + url, { method: body ? 'POST' : 'GET', headers: { cookie, origin: site, 'content-type': 'application/json' }, body: body && JSON.stringify(body) })
    return { status: r.status, body: (await r.json()) as T }
  }
  return {
    call,
    apply: async (given_name = 'Ada') => (await call<Card>('/api/cards', { given_name, family_name: 'Starling', birth_date: '1990-01-31', portrait })).body,
    state: async (id: string) => (await call<Card>(`/api/cards/${id}`)).body.state,
  }
}

// Someone who asks for a card: another service, such as Utopia ID
let verifier: KitAgent
let stopVerifier: () => Promise<void>
const results: PresentationResult[] = []
async function startVerifier() {
  const mongo = await new MongoClient(mongoBase).connect()
  const app = express()
  const verifierPort = await freePort()
  const server = app.listen(verifierPort)
  verifier = await createAgent({ app, publicUrl: `http://localhost:${verifierPort}`, db: mongo.db(`${dbName}-verifier`), walletKey: 'verifier-wallet-key', label: 'Verifier', contexts, onResult: { check: (r) => results.push(r) } })
  stopVerifier = async () => {
    await verifier.shutdown()
    server.close()
    server.closeAllConnections()
    await mongo.db(dbName).dropDatabase()
    await mongo.db(`${dbName}-verifier`).dropDatabase()
    await mongo.close()
  }
}
const domain = 'verifier.example'
async function askFor(wallet: Wallet, reveal: string[]) {
  const { id, invitationUrl } = await verifier.requestPresentation({ kind: 'check', domain, query: [{ type: CREDENTIAL_TYPE_ID, reveal, reason: 'To test' }] })
  const outcome = await wallet.next(await wallet.connect(invitationUrl))
  return { outcome, result: await vi.waitFor(() => results.find((r) => r.id === id) ?? Promise.reject(new Error('no result'))) }
}

const wallets: Wallet[] = []
const openWallet = async (name: string, onOffer: () => boolean | Promise<boolean> = () => true) => {
  const wallet = await createWallet({ dir: path.join(dir, name), hosts: { 'citizens.utopia-world.dev': site }, onOffer, onRequest: () => true })
  wallets.push(wallet)
  return wallet
}

let ada: Awaited<ReturnType<typeof signUp>>
let first: Card
let wallet: Wallet

beforeAll(async () => {
  makeCertificates()
  port = await freePort()
  site = `http://localhost:${port}`
  await Promise.all([startOffice(), startVerifier()])
  ;[ada, wallet] = await Promise.all([signUp('ada'), openWallet('ada')])
}, 90_000)
afterAll(async () => {
  for (const w of wallets) await w.shutdown().catch(() => undefined)
  await killOffice().catch(() => undefined)
  await stopVerifier?.()
  rmSync(dir, { recursive: true, force: true })
})

test('the wallet gets the card', async () => {
  first = await ada.apply()
  expect(first).toMatchObject({ state: 'invited', claims: { citizen_number: expect.stringMatching(/^UT-\d{8}$/) } })
  const outcome = await wallet.next(await wallet.connect(first.invitationUrl))
  if (outcome.type !== 'received') throw new Error(JSON.stringify(outcome))
  expect(outcome.credential.types).toEqual([CREDENTIAL_TYPE_ID])
  expect(outcome.credential.credential).toMatchObject({
    issuer: `did:web:localhost%3A${port}`,
    credentialSubject: { id: wallet.did, ...first.claims, portrait, self_declared: true },
    credentialStatus: { statusListCredential: `${site}/status/1`, statusPurpose: 'revocation' },
  })
  await vi.waitFor(async () => expect(await ada.state(first.id)).toBe('issued'))
})

test('it shows only the citizen number, and that verifies', async () => {
  const { result } = await askFor(wallet, ['/credentialSubject/citizen_number'])
  if (result.declined) throw new Error(result.error)
  const [credential] = credentialsOf(result.presentation)
  expect(credential!.credentialSubject).toEqual({ id: wallet.did, citizen_number: first.claims.citizen_number })
  const text = JSON.stringify(result.presentation)
  for (const hidden of ['Starling', 'Ada', '1990-01-31', portrait.slice(30, 90)]) expect(text).not.toContain(hidden)
  // Resolves the office's published DID document over HTTP
  expect(await verifyPresentation(result.presentation, { challenge: result.challenge, domain, documentLoader: verifier.documentLoader })).toEqual({ verified: true, holder: wallet.did })
})

test("a second wallet can't present the first one's card", async () => {
  const thief = await openWallet('thief')
  const [card] = await wallet.credentials()
  await thief.credo.genericRecords.save({ content: { credential: card!.credential as never, types: card!.types, receivedAt: new Date().toISOString() }, tags: { kind: 'credential' } })
  const { outcome, result } = await askFor(thief, ['/credentialSubject/citizen_number'])
  expect(outcome.type).toBe('failed')
  expect(result).toMatchObject({ declined: true, error: expect.stringMatching(/not bound to the holder/) })
})

test('killed in the middle of an exchange, the office finishes it; the citizen keeps their number', async () => {
  const again = await ada.apply('Adah')
  expect(again.claims.citizen_number).toBe(first.claims.citizen_number)
  let decide = (_: boolean) => {}
  const slow = await openWallet('slow', () => new Promise((resolve) => (decide = resolve)))
  const { connectionId } = await slow.connect(again.invitationUrl)
  await vi.waitFor(async () => expect(await ada.state(again.id)).toBe('offered'))
  await killOffice()
  await startOffice()
  decide(true)
  expect((await slow.next({ connectionId })).type).toBe('received')
  await vi.waitFor(async () => expect(await ada.state(again.id)).toBe('issued'))
})

test('applying twice at once gives one number; accounts have their own', async () => {
  const eve = await signUp('eve')
  const [a, b] = await Promise.all([eve.apply('Eve'), eve.apply('Eve')])
  expect(a.claims.citizen_number).toBe(b.claims.citizen_number)
  expect(a.claims.citizen_number).not.toBe(first.claims.citizen_number)
  // Nor can one see the other's card
  expect((await eve.call(`/api/cards/${first.id}`)).status).toBe(404)
})

test('applying needs an account, and a complete form', async () => {
  expect((await fetch(`${site}/api/cards`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status).toBe(401)
  expect(await ada.call('/api/cards', { given_name: 'Ada' })).toMatchObject({ status: 400, body: { error: expect.any(String) } })
})

test('revoking needs the token, and shows in the published list', async () => {
  const statusOf = async () => {
    const [card] = await wallet.credentials()
    const entry = card!.credential.credentialStatus as { statusListCredential: string; statusListIndex: string }
    const list = (await (await fetch(entry.statusListCredential)).json()) as any
    expect(await verifyCredential(list, verifier.documentLoader)).toEqual({ verified: true })
    expect(list.id).toBe(entry.statusListCredential)
    return readStatus(list, entry.statusListIndex)
  }
  const url = `${site}/api/office/cards`
  const headers = (token: string) => ({ authorization: `Bearer ${token}`, 'content-type': 'application/json' })
  expect(await statusOf()).toBe(false)
  for (const init of [{}, { headers: headers('wrong') }]) {
    expect((await fetch(url, init)).status).toBe(401)
    expect((await fetch(`${url}/${first.id}/revoke`, { ...init, method: 'POST' })).status).toBe(401)
  }
  expect(await statusOf()).toBe(false)

  const found = (await (await fetch(`${url}?citizen_number=${first.claims.citizen_number}`, { headers: headers(adminToken) })).json()) as object[]
  expect(found).toHaveLength(2)
  expect(JSON.stringify(found)).not.toContain('base64')
  const revoked = await fetch(`${url}/${first.id}/revoke`, { method: 'POST', headers: headers(adminToken), body: JSON.stringify({ reason: 'Lost wallet' }) })
  expect(await revoked.json()).toMatchObject({ state: 'revoked', revokedReason: 'Lost wallet' })
  expect(await statusOf()).toBe(true)
  expect(await ada.state(first.id)).toBe('revoked')
})

test('the dates of revocation agree with the list, before and after a revocation', async () => {
  const ajv = new Ajv2020({ allowUnionTypes: true })
  ajv.addSchema(JSON.parse(readFileSync('tests/card-evidence.schema.json', 'utf8')), 'cards')
  const fits = ajv.getSchema('cards#/$defs/revocationDates')!
  const read = async (url: string) => {
    const response = await fetch(url)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain('application/vc')
    expect(response.headers.get('access-control-allow-origin')).toBe('*')
    expect(response.headers.get('cache-control')).toBe('no-cache')
    const document = (await response.json()) as any
    expect(await verifyCredential(document, verifier.documentLoader)).toEqual({ verified: true })
    expect(document.id).toBe(url)
    return document
  }
  const grace = await signUp('grace')
  const card = await grace.apply('Grace')
  const db = new MongoClient(`${mongoBase}/${dbName}`)
  const indexes = (await db.db().collection('cards').find().toArray()).map((c) => ({ id: c._id as unknown as string, index: String(c.statusIndex) }))
  await db.close()
  const look = async () => {
    const [list, dates] = [await read(`${site}/status/1`), await read(`${site}/status/1/dates`)]
    // The schema wants https, as in production
    expect(fits(JSON.parse(JSON.stringify(dates).replaceAll(site, 'https://citizens.example'))), JSON.stringify(fits.errors)).toBe(true)
    expect(dates.issuer).toBe(list.issuer)
    expect(dates.proof.cryptosuite).toBe('ecdsa-rdfc-2019')
    const revoked: string[] = []
    for (const { index } of indexes) if (await readStatus(list, index)) revoked.push(index)
    const revocations = dates.credentialSubject.revocations as { statusListIndex: string; revokedAt: string }[]
    expect(revocations.map((r) => r.statusListIndex).sort()).toEqual(revoked.sort())
    return revocations
  }
  const { index } = indexes.find((c) => c.id === card.id)!
  const before = await look()
  expect(before).toHaveLength(1)
  expect(before[0]!.statusListIndex).not.toBe(index)

  const asked = Date.now()
  await fetch(`${site}/api/office/cards/${card.id}/revoke`, { method: 'POST', headers: { authorization: `Bearer ${adminToken}`, 'content-type': 'application/json' }, body: JSON.stringify({ reason: 'Stolen phone' }) })
  const after = await look()
  expect(after).toHaveLength(2)
  expect(after).toContainEqual(before[0])
  const added = after.find((r) => r.statusListIndex === index)!
  // Nor anything about whose it is, or why
  expect(Object.keys(added)).toEqual(['statusListIndex', 'revokedAt'])
  expect(Date.parse(added.revokedAt)).toBeGreaterThanOrEqual(asked)
  expect(Date.parse(added.revokedAt)).toBeLessThan(Date.now() + 1000)

  for (const missing of ['/status/2', '/status/2/dates', '/status/1/other']) {
    const response = await fetch(site + missing)
    expect([response.status, response.headers.get('access-control-allow-origin')]).toEqual([404, '*'])
  }
})

test('the DID document has the certificate chain, and the published files are there', async () => {
  const did = (await (await fetch(`${site}/.well-known/did.json`)).json()) as any
  expect(did.verificationMethod.map((m: any) => [m.id, m.type])).toEqual([[`${did.id}#key-1`, 'Multikey'], [`${did.id}#key-1-x509`, 'JsonWebKey']])
  expect(did.verificationMethod[1].publicKeyJwk.x5c).toHaveLength(2)
  expect(JSON.stringify(did)).not.toMatch(/"d":/)
  for (const file of ['/contexts/CitizenCard/v1.jsonld', '/shapes/CitizenCard/v1-full.ttl', '/shapes/CitizenCard/v1-presentation.ttl']) {
    const response = await fetch(site + file)
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toContain('immutable')
  }
  expect(log).not.toMatch(/PRIVATE KEY|base64,/)
})
