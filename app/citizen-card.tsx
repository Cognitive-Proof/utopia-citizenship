// The Citizen Card as people see it (the credential carries the same claims)
export type CardView = {
  citizen_number: string
  given_name: string
  family_name: string
  birth_date: string
  expiry_date?: string
  portrait?: string
}
export type CardRecord = { id: string; claims: CardView; state: string; error: string | null; invitationUrl: string | null; createdAt: string }

export const STATE_LABELS: Record<string, string> = {
  invited: 'Waiting for your wallet',
  connected: 'Wallet connected',
  offered: 'Accept the card in your wallet',
  issued: 'In your wallet',
  declined: 'Declined in the wallet',
  failed: 'Not issued',
  revoked: 'Revoked',
}

export function CitizenCard({ claims, className = '' }: { claims: CardView; className?: string }) {
  return (
    <div className={`card-preview ${className}`}>
      <div className="card-top">
        <img src="/logo.svg" alt="" width={36} height={36} />
        <div>
          <div className="card-country">REPUBLIC OF UTOPIA</div>
          <div className="card-title">CITIZEN CARD</div>
        </div>
        <span className="card-uto">UT</span>
      </div>
      <div className="card-body">
        {claims.portrait ? <img className="card-photo" src={claims.portrait} alt="Card photo" /> : <div className="card-photo" />}
        <div>
          <dl>
            <div className="wide">
              <dt>Surname</dt>
              <dd>{claims.family_name.toUpperCase()}</dd>
            </div>
            <div className="wide">
              <dt>Given names</dt>
              <dd>{claims.given_name.toUpperCase()}</dd>
            </div>
            <div>
              <dt>Date of birth</dt>
              <dd>{claims.birth_date}</dd>
            </div>
            <div>
              <dt>Expires</dt>
              <dd>{claims.expiry_date ?? '—'}</dd>
            </div>
            <div className="wide">
              <dt>Citizen number</dt>
              <dd>{claims.citizen_number}</dd>
            </div>
          </dl>
          <div className="card-declared">Self-declared</div>
        </div>
      </div>
    </div>
  )
}
