import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "How it works | Marrow",
  description: "This page moved to Firebase logic.",
  robots: { index: false },
};

/** Local fallback. Firebase Hosting sends /how-it-works to /firebase-logic with a 301. */
export default function HowItWorksPage() {
  return <main className="mx-auto min-h-screen w-full max-w-4xl px-4 py-16 sm:px-10">
    <meta httpEquiv="refresh" content="0; url=/firebase-logic" />
    <h1 className="marrow-heading text-4xl">How it works has moved</h1>
    <p className="mt-3 text-muted">The how it works page and the Firebase logic page are now one page.</p>
    <Link href="/firebase-logic" className="mt-4 inline-flex min-h-11 items-center text-action underline underline-offset-4">Go to Firebase logic</Link>
  </main>;
}
