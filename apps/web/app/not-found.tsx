import Link from 'next/link';

// One generic message for missing and forbidden records alike (THREAT_MODEL T-01).
export default function NotFound() {
  return (
    <main id="main" className="mx-auto w-full max-w-3xl px-4 pt-10">
      <section aria-labelledby="page-title" className="rounded-lg border border-line bg-surface p-6">
        <h1 id="page-title" className="text-2xl font-semibold">
          Not found or you don't have access
        </h1>
        <p className="mt-2">
          <Link href="/" className="text-accent underline underline-offset-4">
            Go to Home
          </Link>
        </p>
      </section>
    </main>
  );
}
