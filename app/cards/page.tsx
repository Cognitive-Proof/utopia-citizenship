'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'

import { useRequireSession } from '@/lib/use-require-session'
import { type CardRecord, CitizenCard, STATE_LABELS } from '../citizen-card'

export default function CardsPage() {
  const { data: session } = useRequireSession()
  const [cards, setCards] = useState<CardRecord[] | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    if (!session) return
    fetch('/api/cards')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then(setCards)
      .catch(() => setError(true))
  }, [session])

  if (!session) return null
  return (
    <>
      <div className="title-row">
        <h1>My cards</h1>
        <Link href="/apply" className="button">
          Apply for a card
        </Link>
      </div>
      {error ? (
        <p className="error">We couldn’t load your cards. Reload the page to try again.</p>
      ) : cards === null ? (
        <p className="muted">Loading your cards…</p>
      ) : cards.length === 0 ? (
        <p className="lede">You have no card yet.</p>
      ) : (
        <>
          <p className="lede">
            You are citizen <strong>{cards[0]!.claims.citizen_number}</strong>. Every card you get has this number.
          </p>
          <div className="cards">
            {cards.map((card) => (
              <Link key={card.id} href={`/card?id=${card.id}`} className="card-tile">
                <CitizenCard claims={card.claims} className={card.state === 'revoked' ? 'card-revoked' : ''} />
                <div className="tile-foot">
                  <span className={`state state-${card.state}`}>{STATE_LABELS[card.state] ?? card.state}</span>
                  <span className="muted small">{new Date(card.createdAt).toLocaleDateString()}</span>
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
    </>
  )
}
