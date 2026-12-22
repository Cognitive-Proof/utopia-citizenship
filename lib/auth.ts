// Better Auth: the applicant's account, by email and password. The account is what a citizen number belongs to.
import { betterAuth } from 'better-auth'
import { mongodbAdapter } from 'better-auth/adapters/mongodb'

import { config } from './config'
import { db } from './db'

export const auth = betterAuth({
  appName: 'Utopia Citizenship Office',
  baseURL: config.publicUrl,
  secret: config.authSecret,
  trustedOrigins: [config.publicUrl],
  // No client: neither a standalone MongoDB nor Firestore is asked for transactions
  database: mongodbAdapter(db),
  emailAndPassword: { enabled: true, minPasswordLength: 8, autoSignIn: true },
})
