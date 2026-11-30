import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { SITE } from "@/lib/site";

type Page = "home" | "samples" | "firebase";

const links: Array<{ page: Page; href: string; label: string }> = [
  { page: "samples", href: "/samples", label: "Sample bills" },
  { page: "firebase", href: "/firebase-logic", label: "Firebase logic" },
];

/** One header for every page. `onReset` lets the home page clear the current bill from the logo. */
export function SiteHeader({ current, onReset, children }: { current: Page; onReset?: () => void; children?: ReactNode }) {
  const mark = <>
    <Image src="/marrow-mark.png" alt="" width={30} height={30} />
    <span className="marrow-heading text-[1.75rem] leading-none">Marrow</span>
  </>;
  return (
    <header className="flex min-h-20 flex-wrap items-center justify-between gap-x-4 border-b border-rule py-2">
      {onReset
        ? <button type="button" onClick={onReset} className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2.5 text-brand">{mark}</button>
        : <Link href="/" className="inline-flex min-h-11 shrink-0 items-center gap-2.5 text-brand">{mark}</Link>}
      <nav aria-label="Marrow" className="flex flex-wrap items-center gap-x-4 text-sm font-medium text-action">
        {children}
        {links.map(({ page, href, label }) => (
          <Link key={href} href={href} aria-current={current === page ? "page" : undefined}
            className={`inline-flex min-h-11 items-center underline-offset-4 ${current === page ? "font-semibold text-brand no-underline" : "underline"}`}>{label}</Link>
        ))}
        <a href={SITE.github} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center underline underline-offset-4">GitHub</a>
        {SITE.demoVideo && <a href={SITE.demoVideo} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center underline underline-offset-4">Watch the demo</a>}
      </nav>
    </header>
  );
}
