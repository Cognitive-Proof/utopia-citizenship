// Settings, from the environment only. In production nothing has a default that would be unsafe.
import { generateKeyPairSync } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const production = process.env.NODE_ENV === 'production'

function secret(name: string, developmentValue: string, minLength: number): string {
  const value = process.env[name]
  if (!value) {
    if (production) throw new Error(`set ${name}`)
    return developmentValue
  }
  if (value.length < minLength) throw new Error(`${name} must be at least ${minLength} characters`)
  return value
}

/** A PEM given as a file's path or as the PEM itself. */
const pem = (value: string) => (value.includes('-----BEGIN ') ? value.replace(/\\n/g, '\n') : readFileSync(value, 'utf8'))

function issuerKey(): string {
  if (process.env.ISSUER_KEY) return pem(process.env.ISSUER_KEY)
  if (production) throw new Error('set ISSUER_KEY to the P-256 signing key (PEM, or a file holding it)')
  const file = path.resolve(process.env.DATA_DIR ?? 'data', 'issuer-key.pem')
  if (!existsSync(file)) {
    mkdirSync(path.dirname(file), { recursive: true })
    const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
    writeFileSync(file, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 })
    console.warn(`no ISSUER_KEY: made a development signing key in ${file}`)
  }
  return readFileSync(file, 'utf8')
}

const port = Number(process.env.PORT ?? 4101)
if (production && !process.env.PUBLIC_URL) throw new Error('set PUBLIC_URL')
const adminToken = process.env.ADMIN_TOKEN || undefined
if (adminToken && adminToken.length < 24) throw new Error('ADMIN_TOKEN must be at least 24 characters')

export const config = {
  production,
  port,
  publicUrl: (process.env.PUBLIC_URL ?? `http://localhost:${port}`).replace(/\/$/, ''),
  authSecret: secret('BETTER_AUTH_SECRET', 'citizens-dev-secret-change-me-citizens-dev-secret', 32),
  walletKey: secret('WALLET_KEY', 'citizens-dev-wallet-key', 16),
  /** Opens the office page. Undefined: the page is off. */
  adminToken,
  issuer: {
    privateKeyPem: issuerKey(),
    ...(process.env.ISSUER_CERTS ? { certificatesPem: pem(process.env.ISSUER_CERTS) } : {}),
    // Every key we have had, and the next one: a JWKS, from utopia-world's deploy/certify.sh
    ...(process.env.PUBLISHED_KEYS ? { publishedKeys: JSON.parse(process.env.PUBLISHED_KEYS).keys } : {}),
    ...(process.env.ISSUER_DID ? { did: process.env.ISSUER_DID } : {}),
  },
}
