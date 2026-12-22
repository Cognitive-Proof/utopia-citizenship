// The Citizenship Office: applications, cards and revocation, over the kit's DIDComm agent and status list.
import { createHash, timingSafeEqual } from 'node:crypto'

import { createAgent, createStatusList, didWebUrl, type StateEvent } from '@cognitive-proof/didcomm-kit'
import type { Express } from 'express'

import { type Application, cardCredential, checkCard, claimsFor, contexts } from './card'
import { config } from './config'
import { type Card, cards, type CardState, citizenNumberFor, db, newId } from './db'

const BEFORE: Partial<Record<CardState, CardState[]>> = {
  connected: ['invited'],
  offered: ['invited', 'connected'],
}

export async function openOffice(app: Express) {
  const agent = await createAgent({
    app,
    publicUrl: config.publicUrl,
    db,
    walletKey: config.walletKey,
    // Until the wallets in use know the names of didcomm-kit 0.2
    formatNames: 'utopia',
    label: 'Utopia Citizenship Office',
    contexts,
    issuer: config.issuer,
    checkCredential: checkCard,
    onState: { card: follow },
  })
  // On the issuer's own host, as verifiers require
  const statusUrl = new URL('/status/1', didWebUrl(agent.did)).href
  const status = createStatusList({ db, issuer: agent.did, url: statusUrl, sign: agent.sign })

  /** Record how a card's exchange is going. May be called more than once for a state. */
  async function follow({ id, state, holder, error }: StateEvent) {
    const before = BEFORE[state]
    await cards.updateOne(
      { exchangeId: id, ...(before ? { state: { $in: before } } : {}) },
      { $set: { state, updatedAt: new Date(), ...(holder ? { holder } : {}), ...(error ? { error } : {}) } },
    )
  }

  return {
    agent,
    status,
    statusPath: new URL(statusUrl).pathname,

    async apply(userId: string, application: Application): Promise<Card> {
      const now = new Date()
      const claims = claimsFor(application, await citizenNumberFor(userId), now)
      const { index, entry } = await status.allocate()
      const card: Card = { _id: newId(), userId, claims, state: 'invited', statusIndex: index, createdAt: now, updatedAt: now }
      const { id, invitationUrl } = await agent.offerCredential({
        kind: 'card',
        credential: cardCredential(agent.did, claims, entry, now),
        goal: 'Receive your Utopia Citizen Card',
      })
      card.exchangeId = id
      card.invitationUrl = invitationUrl
      await cards.insertOne(card)
      return card
    },

    /** Revoke a card, for good. False if it already was. */
    async revoke(card: Card, reason?: string): Promise<boolean> {
      // The list first: it's what verifiers see
      const changed = await status.revoke(card.statusIndex)
      await cards.updateOne({ _id: card._id, revokedAt: { $exists: false } }, { $set: { revokedAt: new Date(), ...(reason ? { revokedReason: reason } : {}) } })
      return changed
    },
  }
}

/** Whether a request carries the office's token. Always false without one configured. */
export function isOfficer(authorization: string | undefined): boolean {
  const given = /^Bearer (.+)$/.exec(authorization ?? '')?.[1]
  if (!config.adminToken || !given) return false
  const digest = (value: string) => createHash('sha256').update(value).digest()
  return timingSafeEqual(digest(given), digest(config.adminToken))
}
