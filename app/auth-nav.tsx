'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'

import { signOut, useSession } from '@/lib/auth-client'

export function AuthNav() {
  const { data: session, isPending } = useSession()
  const router = useRouter()
  if (isPending) return <nav className="nav" />
  if (!session) {
    return (
      <nav className="nav">
        <Link href="/apply">Citizen Card</Link>
        <Link href="/login">Sign in</Link>
      </nav>
    )
  }
  return (
    <nav className="nav">
      <Link href="/apply">Citizen Card</Link>
      <Link href="/cards">My cards</Link>
      <button
        className="linkish"
        onClick={async () => {
          await signOut()
          router.push('/')
        }}
      >
        Sign out
      </button>
    </nav>
  )
}
