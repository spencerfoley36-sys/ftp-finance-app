import type { ReactNode } from 'react';
import { requireUser } from '@/lib/auth';
import { BottomNav, SidebarNav } from './nav-links';

/** Shell for signed-in pages. proxy.ts already redirects signed-out visitors; this re-checks. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  await requireUser();
  return (
    <>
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
    </>
  );
}
