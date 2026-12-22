import Link from 'next/link'

import { CitizenCard } from './citizen-card'

export default function Home() {
  return (
    <>
      <section className="hero">
        <div>
          <p className="eyebrow">Citizen Card</p>
          <h1>Your Utopia Citizen Card, in your wallet</h1>
          <p className="lede">
            Say who you are, and we issue your card straight to your digital wallet. When someone asks for it, you show only
            what they need: your citizen number, say, and not your photo.
          </p>
          <Link href="/apply" className="button button-lg">
            Get your Citizen Card
          </Link>
          <p className="muted small">
            Citizenship of Utopia is self-declared. We don’t check who you are, and the card says so.
          </p>
        </div>
        <CitizenCard
          claims={{
            family_name: 'More',
            given_name: 'Thomas',
            birth_date: '1990-02-07',
            expiry_date: '2031-12-21',
            citizen_number: 'UT-15160207',
            portrait: '/portraits/male.jpg',
          }}
        />
      </section>

      <section className="steps">
        <div className="step">
          <span className="step-n">1</span>
          <h3>Make an account</h3>
          <p>Your citizen number belongs to it. Apply again later, and you keep the same number.</p>
        </div>
        <div className="step">
          <span className="step-n">2</span>
          <h3>Declare yourself</h3>
          <p>Your name, your date of birth and a photo, which you can take here.</p>
        </div>
        <div className="step">
          <span className="step-n">3</span>
          <h3>Accept the card</h3>
          <p>Scan the code with your wallet. The card is signed, bound to your wallet, and valid for five years.</p>
        </div>
      </section>
    </>
  )
}
