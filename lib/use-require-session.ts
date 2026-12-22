'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

import { useSession } from './auth-client'

/** The signed-in session; sends anyone signed out to /signup. */
export function useRequireSession() {
  const result = useSession()
  const router = useRouter()
  useEffect(() => {
    if (!result.isPending && !result.data) router.replace('/signup')
  }, [result.isPending, result.data, router])
  return result
}
