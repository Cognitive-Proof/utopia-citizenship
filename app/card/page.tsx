'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import QRCode from 'qrcode'
import { Suspense, useEffect, useState } from 'react'

import { useRequireSession } from '@/lib/use-require-session'
import { type CardRecord, CitizenCard, STATE_LABELS } from '../citizen-card'

export default function CardPage() {
  return (
    <Suspense>
      <Card />
    </Suspense>
  )
}

function Card() {
  const { data: session } = useRequireSession()
  const id = useSearchParams().get('id') ?? ''
  const [card, setCard] = useState<CardRecord | null>(null)
  const [missing, setMissing] = useState(false)
  const [qr, setQr] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!session || !id) return
    let stop = false
    let timer: ReturnType<typeof setTimeout>
    const tick = async () => {
      try {
        const res = await fetch(`/api/cards/${encodeURIComponent(id)}`)
        if (stop) return
        if (res.status === 404) return setMissing(true)
        if (res.ok) {
          const body = (await res.json()) as CardRecord
          setCard(body)
          if (['issued', 'declined', 'failed', 'revoked'].includes(body.state)) return
        }
      } catch {
        // try again
      }
      if (!stop) timer = setTimeout(tick, 1500)
    }
    void tick()
    return () => {
      stop = true
      clearTimeout(timer)
    }
  }, [id, session])

  const invitation = card?.invitationUrl
  useEffect(() => {
    if (invitation) void QRCode.toDataURL(invitation, { width: 560, margin: 1, errorCorrectionLevel: 'L' }).then(setQr)
  }, [invitation])

  if (!id || missing) {
    return (
      <div className="narrow">
        <h1>No such card</h1>
        <Link href="/cards">Back to my cards</Link>
      </div>
    )
  }
  if (!card) return <p className="muted">Loading…</p>
  const { claims, state } = card

  if (state === 'issued' || state === 'revoked') {
    const revoked = state === 'revoked'
    return (
      <div className="narrow center">
        {!revoked && <div className="tick">✓</div>}
        <h1>{revoked ? 'This card is revoked' : 'Your card is in your wallet'}</h1>
        <p className="lede">
          {revoked ? (
            <>The office revoked this card, so it’s no longer accepted. Your citizen number is still {claims.citizen_number}.</>
          ) : (
            <>
              You are citizen <strong>{claims.citizen_number}</strong>. Your card is valid until {claims.expiry_date}.
            </>
          )}
        </p>
        <CitizenCard claims={claims} className={`card-issued ${revoked ? 'card-revoked' : ''}`} />
        <Link href={revoked ? '/apply' : '/cards'} className="button">
          {revoked ? 'Apply for a new card' : 'My cards'}
        </Link>
      </div>
    )
  }

  const over = state === 'declined' || state === 'failed'
  return (
    <div className="narrow">
      <p className="crumbs">
        <Link href="/cards">My cards</Link> › Add to wallet
      </p>
      <h1>Add your card to your wallet</h1>
      <p className="lede">
        You are citizen <strong>{claims.citizen_number}</strong>. Scan the code with your wallet, then accept the card there.
      </p>
      <div className="offer">
        <div className="qr">{qr && !over ? <img src={qr} alt="QR code of the invitation" width={280} height={280} /> : null}</div>
        <div className="offer-side">
          <button
            className="button button-lg"
            disabled={over}
            onClick={async () => {
              await navigator.clipboard.writeText(invitation ?? '')
              setCopied(true)
              setTimeout(() => setCopied(false), 2000)
            }}
          >
            {copied ? 'Copied' : 'Copy invitation'}
          </button>
          {over ? (
            <p className="error">
              {state === 'declined' ? 'You declined the card in your wallet.' : `The card could not be issued${card.error ? `: ${card.error}` : ''}.`}{' '}
              <Link href="/apply">Apply again</Link>
            </p>
          ) : (
            <p className="status" role="status">
              <span className="spinner" /> {STATE_LABELS[state] ?? state}…
            </p>
          )}
          <p className="hint">
            Wallet on this device? Copy the invitation and paste it under <strong>Accept invitation</strong>. Your wallet needs
            DIDComm v2.
          </p>
        </div>
      </div>
      {!over && (
        <details className="raw">
          <summary>Invitation link</summary>
          <code>{invitation}</code>
        </details>
      )}
    </div>
  )
}
