'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { useRequireSession } from '@/lib/use-require-session'
import { PhotoPicker, samplePhoto } from '../photo'

const empty = { given_name: '', family_name: '', birth_date: '', portrait: '' }
// Test applicants for the Test Fill button, taken in turn. They match the sample photos
const TEST_APPLICANTS = [
  { given_name: 'Ada', family_name: 'Utopos', birth_date: '1992-03-14' },
  { given_name: 'Raphael', family_name: 'Hythlodaeus', birth_date: '1985-06-21' },
]

export default function ApplyPage() {
  const { data: session } = useRequireSession()
  const router = useRouter()
  const [form, setForm] = useState(empty)
  const [declared, setDeclared] = useState(false)
  const [nextTest, setNextTest] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  if (!session) return null

  const field = (key: 'given_name' | 'family_name' | 'birth_date') => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value }),
  })

  async function testFill() {
    const i = nextTest % TEST_APPLICANTS.length
    setNextTest(i + 1)
    setError(null)
    setForm({ ...TEST_APPLICANTS[i]!, portrait: await samplePhoto(i) })
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (!form.portrait) return setError('Add a photo.')
    setBusy(true)
    try {
      const res = await fetch('/api/cards', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(form) })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error ?? 'Something went wrong. Try again.')
      router.push(`/card?id=${body.id}`)
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="narrow">
      <p className="crumbs">
        <Link href="/">Home</Link> › Citizen Card
      </p>
      <div className="title-row">
        <h1>Get your Citizen Card</h1>
        <button type="button" className="button button-ghost" onClick={testFill} title="Fill every field with test data">
          Test Fill
        </button>
      </div>
      <p className="lede">Enter your details as they should appear on your card. All fields are required.</p>
      <p className="notice">
        <strong>This is self-declared.</strong> We don’t check what you enter, and your card says so to anyone you show it to.
        Utopia is fictional: use made-up details if you like.
      </p>

      <form className="form" onSubmit={submit}>
        <fieldset>
          <legend>About you</legend>
          <div className="row">
            <label>
              Given names
              <input required autoComplete="given-name" maxLength={100} {...field('given_name')} />
            </label>
            <label>
              Surname
              <input required autoComplete="family-name" maxLength={100} {...field('family_name')} />
            </label>
          </div>
          <label>
            Date of birth
            <input required type="date" min="1900-01-01" max={new Date().toISOString().slice(0, 10)} autoComplete="bday" {...field('birth_date')} />
          </label>
        </fieldset>
        <fieldset>
          <legend>Photo</legend>
          <PhotoPicker photo={form.portrait} onPhoto={(portrait) => setForm((f) => ({ ...f, portrait }))} />
        </fieldset>
        <label style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <input type="checkbox" required checked={declared} onChange={(e) => setDeclared(e.target.checked)} style={{ minHeight: 0, width: 18, height: 18 }} />
          I declare myself a citizen of Utopia.
        </label>
        {error && <p className="error">{error}</p>}
        <button className="button button-lg" disabled={busy}>
          {busy ? 'Preparing your card…' : 'Get my card'}
        </button>
      </form>
    </div>
  )
}
