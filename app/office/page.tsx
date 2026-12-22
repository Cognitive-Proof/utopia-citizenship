'use client'

import { type FormEvent, useState } from 'react'

import { STATE_LABELS } from '../citizen-card'

type OfficeCard = {
  id: string
  citizen_number: string
  name: string
  issue_date: string
  expiry_date: string
  state: string
  revokedReason: string | null
}

// The token stays in this page's memory: gone on reload, and never in storage or a URL
export default function OfficePage() {
  const [token, setToken] = useState('')
  const [open, setOpen] = useState(false)
  const [number, setNumber] = useState('')
  const [cards, setCards] = useState<OfficeCard[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [revoking, setRevoking] = useState<OfficeCard | null>(null)
  const [reason, setReason] = useState('')

  async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(path, { ...init, headers: { ...init.headers, authorization: `Bearer ${token}` } })
    const body = await res.json()
    if (!res.ok) throw new Error(body.error ?? 'Something went wrong')
    return body as T
  }
  async function attempt(work: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await work()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const load = (e?: React.FormEvent) => {
    e?.preventDefault()
    return attempt(async () => {
      setCards(await call<OfficeCard[]>(`/api/office/cards${number.trim() ? `?citizen_number=${encodeURIComponent(number.trim())}` : ''}`))
      setOpen(true)
    })
  }
  const revoke = (event: FormEvent) => {
    event.preventDefault()
    const card = revoking!
    void attempt(async () => {
      const updated = await call<OfficeCard>(`/api/office/cards/${card.id}/revoke`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ reason }),
      })
      setCards((all) => all.map((c) => (c.id === updated.id ? updated : c)))
      setRevoking(null)
    })
  }

  if (!open) {
    return (
      <div className="narrow">
        <h1>Office</h1>
        <p className="lede">For staff of the Citizenship Office.</p>
        <form className="form" onSubmit={load}>
          <fieldset>
            <legend>Staff access</legend>
            <label>
              Office token
              <input type="password" required autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} />
            </label>
          </fieldset>
          {error && <p className="error">{error}</p>}
          <button className="button button-lg" disabled={busy}>
            {busy ? 'Checking…' : 'Open'}
          </button>
        </form>
      </div>
    )
  }
  return (
    <>
      <h1>Cards</h1>
      <p className="lede">Revoking a card can’t be undone. Verifiers see it within minutes. The citizen can apply for a new one.</p>
      <form className="form toolbar" onSubmit={load}>
        <label style={{ flex: '0 1 260px' }}>
          Citizen number
          <input placeholder="UT-12345678" value={number} onChange={(e) => setNumber(e.target.value)} />
        </label>
        <button className="button" disabled={busy}>
          {number.trim() ? 'Find' : 'Refresh'}
        </button>
      </form>
      {error && <p className="error">{error}</p>}
      {cards.length === 0 ? (
        <p className="muted">No cards{number.trim() ? ' with that number' : ' yet'}.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Citizen number</th>
                <th>Name</th>
                <th>Issued</th>
                <th>Expires</th>
                <th>State</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {cards.map((card) => (
                <tr key={card.id}>
                  <td>{card.citizen_number}</td>
                  <td>{card.name}</td>
                  <td>{card.issue_date}</td>
                  <td>{card.expiry_date}</td>
                  <td>
                    <span className={`state state-${card.state}`}>{card.state === 'issued' ? 'Issued' : (STATE_LABELS[card.state] ?? card.state)}</span>
                    {card.revokedReason && <div className="muted small">{card.revokedReason}</div>}
                  </td>
                  <td>
                    {card.state !== 'revoked' && (
                      <button type="button" className="button button-danger" disabled={busy} onClick={() => (setReason(''), setRevoking(card))}>
                        Revoke
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {revoking && (
        <dialog className="ask" ref={(d) => { if (d && !d.open) d.showModal() }} onClose={() => setRevoking(null)} aria-labelledby="ask-title">
          <form className="form" onSubmit={revoke}>
            <h2 id="ask-title">Revoke {revoking.name}’s card?</h2>
            <p className="muted">{revoking.citizen_number}. This can’t be undone.</p>
            <label>
              Reason, for the office’s records
              <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} autoFocus />
            </label>
            {error && <p className="error" role="alert">{error}</p>}
            <div className="ask-buttons">
              <button className="button button-danger" disabled={busy}>Revoke card</button>
              <button type="button" className="button button-ghost" onClick={() => setRevoking(null)}>Cancel</button>
            </div>
          </form>
        </dialog>
      )}
    </>
  )
}
