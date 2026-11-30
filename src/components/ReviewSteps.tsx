"use client";

import { useEffect, useState, type ReactNode } from "react";

export const reviewSteps = [
  { id: "step-findings", title: "Findings" },
  { id: "step-understand", title: "Understand" },
  { id: "step-act", title: "Act" },
] as const;

/** Small step indicator that links to each part of the review and stays in view on wide screens. */
export function ReviewSteps() {
  const [active, setActive] = useState<string>(reviewSteps[0].id);
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((records) => {
      const visible = records.find((record) => record.isIntersecting);
      if (visible) setActive(visible.target.id);
    }, { rootMargin: "-20% 0px -70% 0px" });
    for (const step of reviewSteps) {
      const element = document.getElementById(step.id);
      if (element) observer.observe(element);
    }
    return () => observer.disconnect();
  }, []);
  return (
    <nav aria-label="Review steps" className="sticky top-0 z-10 -mx-4 mt-6 border-y border-rule bg-paper/95 px-4 backdrop-blur sm:mx-0 sm:px-0">
      <ol className="flex flex-wrap gap-x-6">
        {reviewSteps.map((step, index) => (
          <li key={step.id}>
            <a href={`#${step.id}`} aria-current={active === step.id ? "step" : undefined}
              className={`flex min-h-11 items-center gap-2 text-sm ${active === step.id ? "font-medium text-ink" : "text-muted"} hover:text-ink`}>
              <span aria-hidden="true" className={`grid size-6 place-items-center rounded-full border text-xs ${active === step.id ? "border-action bg-action text-paper" : "border-rule"}`}>{index + 1}</span>
              {step.title}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function StepSection({ id, title, intro, children }: {
  id: (typeof reviewSteps)[number]["id"];
  title: string;
  intro: string;
  children: ReactNode;
}) {
  const number = reviewSteps.findIndex((step) => step.id === id) + 1;
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-16 pt-9">
      <p className="text-xs uppercase tracking-wide text-muted">Step {number} of {reviewSteps.length}</p>
      <h2 id={`${id}-title`} className="marrow-heading mt-1 text-3xl sm:text-4xl">{title}</h2>
      <p className="mt-2 max-w-[60ch] text-sm leading-relaxed text-muted">{intro}</p>
      {children}
    </section>
  );
}
