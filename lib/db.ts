// MongoDB: Better Auth's users and sessions, the citizens' numbers, and the cards. The kit keeps its own collections
// (DIDComm records and keys, exchanges, status list) in the same database.
import { randomInt, randomUUID } from 'node:crypto'

import { type Collection, MongoClient, MongoServerError } from 'mongodb'

export const mongo = new MongoClient(process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27101/citizens')
export const db = mongo.db()

/** The card's claims, as the credential carries them (its credentialSubject, without the wallet's id). */
export type CardClaims = {
  citizen_number: string // UT-12345678
  given_name: string
  family_name: string
  birth_date: string
  portrait: string // data:image/jpeg;base64,…
  issue_date: string
  expiry_date: string
  issuing_authority: 'Utopia Citizenship Office'
  issuing_country: 'UT'
  self_declared: true
}

/** One per account: the number is the citizen's, whatever cards they get. */
export type Citizen = { _id: string; citizenNumber: string; createdAt: Date }

export type CardState = 'invited' | 'connected' | 'offered' | 'issued' | 'declined' | 'failed'
export type Card = {
  _id: string
  userId: string
  claims: CardClaims
  state: CardState
  error?: string
  exchangeId?: string
  invitationUrl?: string
  statusIndex: number
  /** The wallet DID the card is bound to, once issued. */
  holder?: string
  createdAt: Date
  updatedAt: Date
  revokedAt?: Date
  revokedReason?: string
}

export const citizens: Collection<Citizen> = db.collection<Citizen>('citizens')
export const cards: Collection<Card> = db.collection<Card>('cards')

export async function connectDb() {
  await mongo.connect()
  await citizens.createIndex({ citizenNumber: 1 }, { unique: true })
  await cards.createIndex({ userId: 1, createdAt: -1 })
  await cards.createIndex({ exchangeId: 1 })
  await cards.createIndex({ createdAt: -1 })
  await cards.createIndex({ 'claims.citizen_number': 1 })
}

const duplicate = (error: unknown) => error instanceof MongoServerError && error.code === 11000

/** The account's citizen number: made the first time, the same ever after. */
export async function citizenNumberFor(userId: string): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const known = await citizens.findOne({ _id: userId })
    if (known) return known.citizenNumber
    const citizenNumber = `UT-${randomInt(100_000_000).toString().padStart(8, '0')}`
    try {
      await citizens.insertOne({ _id: userId, citizenNumber, createdAt: new Date() })
      return citizenNumber
    } catch (error) {
      // Either the number is taken (draw again) or another request just made this citizen's (read it)
      if (!duplicate(error)) throw error
    }
  }
  throw new Error('no free citizen number found')
}

export const newId = () => randomUUID()
