import type { Metadata } from 'next'
import Link from 'next/link'

import { AuthNav } from './auth-nav'
import './globals.css'

export const metadata: Metadata = {
  title: 'Utopia Citizenship Office',
  description: 'Declare yourself a citizen of Utopia and add your Citizen Card to your digital wallet.',
  icons: { icon: '/logo.svg' },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="govbar">Official website of the Republic of Utopia</div>
        <header className="header">
          <div className="wrap header-inner">
            <Link href="/" className="brand">
              <img src="/logo.svg" alt="" width={44} height={44} />
              <span>
                <span className="brand-top">Republic of Utopia</span>
                <span className="brand-name">Citizenship Office</span>
              </span>
            </Link>
            <AuthNav />
          </div>
        </header>
        <main className="wrap main">{children}</main>
        <footer className="footer">
          <div className="wrap">
            © Citizenship Office, Republic of Utopia · A demonstration issuer: Utopia is fictional, and its Citizen Card
            identifies nobody. · <Link href="/vocab">Card vocabulary</Link>
          </div>
        </footer>
      </body>
    </html>
  )
}
