'use client'

import { createAuthClient } from 'better-auth/react'

// Same origin: BetterAuth is served at /api/auth by server.ts
export const authClient = createAuthClient()
export const { useSession, signIn, signUp, signOut } = authClient
