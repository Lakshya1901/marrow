import type { Metadata } from "next";
import Link from "next/link";
import { FirebaseArchitectureView } from "@/components/FirebaseArchitectureView";
import { ToolComparison } from "@/components/ToolComparison";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Firebase logic | Marrow", description: "See where Firebase runs and what it receives." };

export default function FirebaseLogicPage() {
  return <main className="mx-auto min-h-screen w-full max-w-4xl px-5 sm:px-10">
    <header className="flex min-h-20 flex-wrap items-center justify-between gap-4 border-b border-rule">
      <Link href="/" className="marrow-heading text-[1.75rem] text-brand">Marrow</Link>
      <Link href="/how-it-works" className="text-sm text-action underline">How it works</Link>
    </header>
    <div className="space-y-8 py-8 sm:py-12">
      <div>
        <h1 className="marrow-heading text-4xl sm:text-6xl">Firebase logic</h1>
        <p className="mt-3 text-muted">Inspect the services behind the review and see what each one receives.</p>
        <a className="mt-3 inline-block text-action underline underline-offset-4" href={`${SITE.github}/blob/main/docs/firebase-logic.md`}>Read full architecture &amp; diagrams on GitHub →</a>
      </div>
      <FirebaseArchitectureView />
      <ToolComparison />
    </div>
  </main>;
}
