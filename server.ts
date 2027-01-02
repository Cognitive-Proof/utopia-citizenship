// One process: Express serves Better Auth (/api/auth), the office's API, the kit's DIDComm endpoint (/didcomm) and
// the published files, and hands every other request to Next.js.
import { fromNodeHeaders, toNodeHandler } from 'better-auth/node'
import express, { type NextFunction, type Request, type Response } from 'express'
import next from 'next'

import { auth } from './lib/auth'
import { AUTHORITY, CONTEXT_URL, CREDENTIAL_TYPE_ID, FULL_SHAPE_URL, PRESENTATION_SHAPE_URL, PUBLISHED, readApplication } from './lib/card'
import { config } from './lib/config'
import { type Card, cards, connectDb, mongo } from './lib/db'
import { isOfficer, openOffice } from './lib/office'

await connectDb()
const nextApp = next({ dev: !config.production })
const handle = nextApp.getRequestHandler()
await nextApp.prepare()

const app = express()
app.disable('x-powered-by')
// Better Auth reads its own bodies, and so does Credo: mount both before any body parser
app.all('/api/auth/{*splat}', toNodeHandler(auth))
const office = await openOffice(app)

// ---- The citizen's side ----

type Authed = Request & { userId?: string }
async function requireUser(req: Authed, res: Response, next: NextFunction) {
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) })
  if (!session) {
    res.status(401).json({ error: 'Sign in first' })
    return
  }
  req.userId = session.user.id
  next()
}

const view = (card: Card) => ({
  id: card._id,
  claims: card.claims,
  state: card.revokedAt ? 'revoked' : card.state,
  error: card.error ?? null,
  invitationUrl: card.invitationUrl ?? null,
  createdAt: card.createdAt,
})

app.post('/api/cards', requireUser, express.json({ limit: '100kb' }), async (req: Authed, res) => {
  let application: ReturnType<typeof readApplication>
  try {
    application = readApplication(req.body ?? {})
  } catch (error) {
    res.status(400).json({ error: (error as Error).message })
    return
  }
  res.status(201).json(view(await office.apply(req.userId!, application)))
})
app.get('/api/cards', requireUser, async (req: Authed, res) => {
  res.json((await cards.find({ userId: req.userId! }).sort({ createdAt: -1 }).limit(50).toArray()).map(view))
})
app.get('/api/cards/:id', requireUser, async (req: Authed, res) => {
  const card = await cards.findOne({ _id: String(req.params.id), userId: req.userId! })
  if (card) res.json(view(card))
  else res.status(404).json({ error: 'No such card' })
})

// ---- The office's side, behind ADMIN_TOKEN ----

function requireOfficer(req: Request, res: Response, next: NextFunction) {
  res.set('Cache-Control', 'no-store')
  if (!config.adminToken) res.status(503).json({ error: 'The office page is off: no ADMIN_TOKEN is set' })
  else if (!isOfficer(req.headers.authorization)) res.status(401).json({ error: 'Wrong office token' })
  else next()
}
// No photo, account or birth date: revoking needs none of them
const officeView = (card: Card) => ({
  id: card._id,
  citizen_number: card.claims.citizen_number,
  name: `${card.claims.given_name} ${card.claims.family_name}`,
  issue_date: card.claims.issue_date,
  expiry_date: card.claims.expiry_date,
  state: card.revokedAt ? 'revoked' : card.state,
  revokedAt: card.revokedAt ?? null,
  revokedReason: card.revokedReason ?? null,
})
app.get('/api/office/cards', requireOfficer, async (req, res) => {
  const number = typeof req.query.citizen_number === 'string' ? req.query.citizen_number.trim() : ''
  const list = await cards.find(number ? { 'claims.citizen_number': number } : {}).sort({ createdAt: -1 }).limit(100).toArray()
  res.json(list.map(officeView))
})
app.post('/api/office/cards/:id/revoke', requireOfficer, express.json({ limit: '2kb' }), async (req, res) => {
  const card = await cards.findOne({ _id: String(req.params.id) })
  if (!card) {
    res.status(404).json({ error: 'No such card' })
    return
  }
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 200) : ''
  await office.revoke(card, reason || undefined)
  res.json(officeView((await cards.findOne({ _id: card._id }))!))
})

// ---- Published: anyone may read these ----

// Immutable: a new version of the card gets new URLs
for (const [url, { file, type }] of Object.entries(PUBLISHED)) {
  app.get(new URL(url).pathname, (_req, res) => {
    res.type(type).set('Cache-Control', 'public, max-age=31536000, immutable').set('Access-Control-Allow-Origin', '*')
    res.sendFile(file)
  })
}
// For browsers on other sites too, whatever the answer: a 404 says something as well, if they can read it
app.use('/status', (_req, res, next) => {
  res.set('Access-Control-Allow-Origin', '*')
  next()
})
app.get(office.statusPath, async (_req, res) => {
  const credential = await office.status.credential()
  res.type('application/vc').set('Cache-Control', 'public, max-age=60').send(JSON.stringify(credential))
})
// When a card was revoked: signed then, and only there for one that was
app.get(`${office.statusPath}/dates/:index`, async (req, res, next) => {
  const credential = await office.status.revocationDate(req.params.index)
  if (!credential) return next()
  res.type('application/vc').set('Cache-Control', 'public, max-age=60').send(JSON.stringify(credential))
})
app.use('/status', (_req, res) => void res.status(404).json({ error: 'Nothing here' }))
const describe = (_req: Request, res: Response) => {
  res.set('Access-Control-Allow-Origin', '*').json({
    id: CREDENTIAL_TYPE_ID,
    name: 'Utopia Citizen Card',
    issuer: office.agent.did,
    authority: AUTHORITY,
    context: CONTEXT_URL,
    shapes: { full: FULL_SHAPE_URL, presentation: PRESENTATION_SHAPE_URL },
  })
}
app.get(new URL(CREDENTIAL_TYPE_ID).pathname, describe)
app.get('/api/issuer', describe)
app.get('/health', (_req, res) => void res.type('text/plain').send('ok'))

app.all('/{*splat}', (req, res) => handle(req, res))
app.use((error: Error, _req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) return next(error)
  const status = (error as { status?: number }).status
  if (status && status < 500) return void res.status(status).json({ error: status === 413 ? 'That is too large' : 'Bad request' })
  console.error(error)
  res.status(500).json({ error: 'Something went wrong at the office. Try again.' })
})

const server = app.listen(config.port, () => {
  console.log(`Utopia Citizenship Office on ${config.publicUrl} (listening on :${config.port})`)
  console.log(`issuer ${office.agent.did} · office page ${config.adminToken ? 'on' : 'off (no ADMIN_TOKEN)'}`)
})

let closing = false
async function shutdown() {
  if (closing) return
  closing = true
  server.close()
  await office.agent.shutdown().catch(() => undefined)
  await mongo.close().catch(() => undefined)
  process.exit(0)
}
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
