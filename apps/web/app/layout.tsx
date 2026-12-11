import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import type { ReactNode } from 'react';
import { BottomNav, SidebarNav } from './nav-links';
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
        <div className="md:grid md:min-h-dvh md:grid-cols-[14rem_1fr]">
          <aside className="hidden border-r border-line bg-surface p-4 md:block">
            <p className="mb-6 px-3 text-base font-semibold">Money Command Center</p>
            <nav aria-label="Main">
              <SidebarNav />
            </nav>
          </aside>
          <main id="main" className="mx-auto w-full max-w-3xl px-4 pb-24 pt-6 md:pb-10">
            {children}
          </main>
        </div>
        <nav aria-label="Main (mobile)" className="fixed inset-x-0 bottom-0 border-t border-line bg-surface md:hidden">
          <BottomNav />
        </nav>
      </body>
    </html>
  );
}
