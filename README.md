# Utopia Citizenship Office

Issues the **Citizen Card**: a W3C Verifiable Credential signed with `ecdsa-sd-2023`, delivered to a wallet over
DIDComm v2. The holder can later show one field of it, such as the citizen number, and keep the rest to themselves.

**Citizenship is self-declared.** The office asks for a name, a date of birth and a photo, checks none of them, and
says so on the site and on the card.

Issuing, DIDComm and the status list come from [`@cognitiveproof/didcomm-kit`](https://github.com/Cognitive-Proof/utopia-didcomm-kit); accounts from Better
Auth; pages from Next.js. One process serves them all.

## Run it


```bash
npm install
npm run db      # MongoDB in Docker, on 127.0.0.1:27101
npm run dev     # http://localhost:4101
```

Without `ISSUER_KEY`, development makes a signing key in `data/` (ignored by git).

Make an account, choose **Get your Citizen Card**, and scan the code with a wallet. Without a phone, copy the
invitation link and use the kit's wallet:

```bash
npx didcomm-test-wallet accept "<invitation link>"
```

## Settings

| Variable | |
|---|---|
| `PUBLIC_URL` | Where browsers and wallets reach the office. Production: `https://citizens.utopia-world.dev` |
| `PORT` | Default 4101 (8080 in the image) |
| `MONGODB_URI` | With the database name. Only plain reads and writes are used: no transactions or change streams |
| `BETTER_AUTH_SECRET` | Signs sessions, 32+ characters |
| `WALLET_KEY` | Encrypts the office's DIDComm keys in the database, 16+ characters. Changing it makes them unreadable |
| `ISSUER_KEY` | P-256 signing key: a file's path, or the PEM itself |
| `ISSUER_CERTS` | Its certificate chain, leaf first: path or PEM. Published as `x5c` in the DID document |
| `PUBLISHED_KEYS` | Every public key the office has had, and the next one, as a JWKS: the DID document lists them all, so cards signed with an old key still verify. `ISSUER_KEY` must be one of them. Without it, only `ISSUER_KEY` is listed |
| `ISSUER_DID` | Only to issue under another did:web than `PUBLIC_URL`'s, in local runs |
| `ADMIN_TOKEN` | Opens `/office`, 24+ characters. Without it the office page is off |
| `DATA_DIR` | Where the development key goes. Default `data` |

With `NODE_ENV=production` the office doesn't start without `PUBLIC_URL`, `BETTER_AUTH_SECRET`, `WALLET_KEY` and
`ISSUER_KEY`.

## What it serves

| | |
|---|---|
| `/apply`, `/card?id=`, `/cards` | Apply, collect a card by QR code and see its state, all your cards |
| `/office` | Find cards by citizen number and revoke them, with `ADMIN_TOKEN` |
| `POST /api/cards`, `GET /api/cards[/:id]` | The same, for the signed-in citizen's own cards |
| `GET /api/office/cards`, `POST /api/office/cards/:id/revoke` | Bearer `ADMIN_TOKEN` |
| `/didcomm` | The DIDComm v2 endpoint. Responses are held, so the host's request timeout must allow for that |
| `/.well-known/did.json` | The did:web document, with the certificate chain |
| `/status/1` | The status list: which cards are revoked. Each card names its place in it |
| `/status/1/dates/:index` | When the card at that place was revoked, signed at that moment. 404 if it wasn't. It doesn't say whose card, or why |
| `/contexts/…`, `/shapes/…` | The published files of `vocab/`, never changed once published: a new version gets new URLs |
| `/api/issuer` | The credential's type, context, shapes and issuer, and where the rest is |
| `/health` | `ok` |

The JSON-LD context and the two SHACL shapes are in `vocab/`. The office checks every card against the full shape
before signing it. `CitizenCard-v1-presentation.ttl` is the one for verifiers: it lets fields be missing.

## Rules it keeps

- A citizen number is unique, and an account keeps the same one however often it applies.
- Applying again gives a new card and **does not revoke the earlier one**: the office does that.
- One invitation gives one card to one wallet, and the card is bound to that wallet's key.
- Exchanges and their state are in MongoDB: a restart in the middle of one doesn't lose it.

The database holds accounts, the claims on each card (photo included), DIDComm state and keys (encrypted), and the
status list. The signing key is never in it.

## Test

```bash
npm run db && npm test
npm run typecheck
```

`tests/flow.test.ts` runs the real server with a certificate chain made on the spot, and takes a card through
issuing, disclosing one field, a stolen presentation, a kill and restart in the middle, and revocation. It uses a
database of its own. Stop `npm run dev` first: Next allows one development server per folder.

## Docker

The kit is a private package, so the build needs the token, as a secret that stays out of the image:

```bash
docker build -t utopia-citizenship .
```
