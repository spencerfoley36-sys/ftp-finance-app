import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Money Command Center', template: '%s · Money Command Center' },
  description: 'A calm, private place to see where your money stands and plan what is next.',
  applicationName: 'Money Command Center',
};

export const viewport: Viewport = {
  themeColor: '#1f5f8b',
  width: 'device-width',
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Reading the request makes every page render per request, so Next.js can stamp
  // the proxy's CSP nonce onto its scripts. Static pages would carry no nonce and be blocked.
  await headers();
  return (
    <html lang="en">
      <body className="min-h-dvh">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-surface focus:px-3 focus:py-2"
        >
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
