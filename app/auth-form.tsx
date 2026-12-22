'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { signIn, signUp } from '@/lib/auth-client'

export function AuthForm({ joining }: { joining: boolean }) {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    // The account needs a name; the card's name is asked for on the application
    const { error } = joining ? await signUp.email({ name: 'Citizen', email, password }) : await signIn.email({ email, password })
    setBusy(false)
    if (error) return setError(error.message ?? 'That did not work. Try again.')
    router.push(joining ? '/apply' : '/cards')
  }

  return (
    <div className="narrow">
      <h1>{joining ? 'Make your account' : 'Sign in'}</h1>
      <p className="lede">
        {joining ? 'Your citizen number will belong to this account, so you can find your cards again.' : 'See your cards, or apply for a new one.'}
      </p>
      <form className="form" onSubmit={submit}>
        <fieldset>
          <legend>Account</legend>
          <label>
            Email
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label>
            {joining ? 'Password (8 characters or more)' : 'Password'}
            <input
              type="password"
              required
              minLength={joining ? 8 : undefined}
              autoComplete={joining ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
        </fieldset>
        {error && <p className="error">{error}</p>}
        <button className="button button-lg" disabled={busy}>
          {joining ? (busy ? 'Making your account…' : 'Make account') : busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <p className="muted">
        {joining ? (
          <>
            Have an account? <Link href="/login">Sign in</Link>
          </>
        ) : (
          <>
            New here? <Link href="/signup">Make an account</Link>
          </>
        )}
      </p>
    </div>
  )
}
