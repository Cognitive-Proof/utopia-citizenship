import Link from 'next/link'

// Where an invitation link lands when it is opened in a browser instead of a wallet
export default function InvitePage() {
  return (
    <div className="narrow center">
      <h1>This is an invitation for your wallet</h1>
      <p className="lede">
        Copy this page’s address and paste it into your wallet under <strong>Accept invitation</strong>.
      </p>
      <Link href="/cards" className="button">
        My cards
      </Link>
    </div>
  )
}
