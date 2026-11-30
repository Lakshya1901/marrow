export interface LiveLink {
  label: string;
  /** A path on the site, such as "/firebase-logic#service-app-check" or "/". */
  href: string;
}

export interface MethodologyRow {
  problem: string;
  today: string;
  tool: string;
  marrow: string;
  live: LiveLink;
}

export const SITE_URL = "https://usemarrow.web.app";

export const methodologyColumns = [
  "Problem patients face",
  "How it's handled today",
  "Firebase tool",
  "What Marrow does now",
  "See it live",
] as const;

export const methodologyRows: readonly MethodologyRow[] = [
  {
    problem: "Bills hold sensitive health and identity data",
    today: "Chatbots and advocacy services need the full bill uploaded",
    tool: "AI Logic `ONLY_ON_DEVICE` (Gemini Nano)",
    marrow: "Reads the raw bill on the device. Cloud fallback for raw bills is blocked in code.",
    live: { label: "Privacy router on every review", href: "/" },
  },
  {
    problem: "Billing codes are hard to understand",
    today: "Patients decode CMS guides alone; chatbots can invent amounts",
    tool: "AI Logic `PREFER_ON_DEVICE`",
    marrow: "Plain-English explanation of each flagged charge on Gemini Nano first; cloud Gemini only with consent and de-identified data. Amounts come from the rules engine.",
    live: { label: "Explanations next to each flagged charge", href: "/" },
  },
  {
    problem: "Writing an appeal is hard",
    today: "Templates or paid advocates",
    tool: "AI Logic `ONLY_IN_CLOUD`",
    marrow: "Suggests letter wording from de-identified findings; the patient edits before downloading",
    live: { label: "\"Suggest wording online\"", href: "/" },
  },
  {
    problem: "A public AI endpoint can be abused",
    today: "A backend proxy holding an API key",
    tool: "App Check (reCAPTCHA Enterprise, limited-use tokens)",
    marrow: "No server to run; only the real app can call the model",
    live: { label: "App Check setup in client.ts", href: "https://github.com/Lakshya1901/marrow/blob/main/src/lib/firebase/client.ts" },
  },
  {
    problem: "Model or threshold changes need a redeploy",
    today: "Ship a new build",
    tool: "Remote Config",
    marrow: "Switch the model, price threshold, cloud kill switch and notice live",
    live: { label: "Remote Config keys in client.ts", href: "https://github.com/Lakshya1901/marrow/blob/main/src/lib/firebase/client.ts" },
  },
  {
    problem: "Tracking a dispute needs an account",
    today: "Sign-ups or spreadsheets",
    tool: "Anonymous Auth + Firestore owner-only rules",
    marrow: "A de-identified checklist from \"Reviewing\" to \"Resolved\", with no sign-up",
    live: { label: "Owner-only firestore.rules", href: "https://github.com/Lakshya1901/marrow/blob/main/firestore.rules" },
  },
  {
    problem: "Reference data goes stale",
    today: "Static PDFs and lists",
    tool: "Firestore public catalog",
    marrow: "Dated, sourced releases of rates and filing links, read-only by rules",
    live: { label: "Catalog reader in catalog.ts", href: "https://github.com/Lakshya1901/marrow/blob/main/src/lib/firebase/catalog.ts" },
  },
  {
    problem: "On-device AI must stay fast",
    today: "Hard to measure",
    tool: "Performance Monitoring",
    marrow: "Duration-only traces for each on-device and cloud path",
    live: { label: "Timings under How we checked", href: "/" },
  },
  {
    problem: "Patients are often offline in clinics",
    today: "Online-only tools",
    tool: "Hosting + service worker",
    marrow: "The full review works offline",
    live: { label: "Offline banner on the review page", href: "/" },
  },
];

export interface JudgingRow {
  criterion: string;
  where: string;
  links: readonly LiveLink[];
}

export const judgingMap: readonly JudgingRow[] = [
  {
    criterion: "Technological Implementation",
    where: "Privacy router on every review, `src/lib/ai/hybrid-router.ts`, the architecture diagrams on this page, and automated tests that upload every sample bill.",
    links: [
      { label: "Diagrams", href: "/firebase-logic#diagrams" },
      { label: "Review a bill", href: "/" },
    ],
  },
  {
    criterion: "Design",
    where: "Home page, then Try an example, the 3-step review and the appeal packet. Realistic bills are on the samples page.",
    links: [
      { label: "Home page", href: "/" },
      { label: "Sample bills", href: "/samples" },
    ],
  },
  {
    criterion: "Potential Impact",
    where: "US patients with confusing hospital and insurance bills. Realistic samples, including a clean bill with no false alarms.",
    links: [{ label: "Sample bills", href: "/samples" }],
  },
  {
    criterion: "Quality of the Idea",
    where: "Sensitivity-tiered routing; AI explains, rules calculate; consent with a payload preview before anything leaves the device.",
    links: [
      { label: "Our innovation", href: "/firebase-logic#innovation" },
      { label: "Routing diagram", href: "/firebase-logic#diagrams" },
    ],
  },
];

const cell = (text: string) => text.replaceAll("|", "\\|");

/** GitHub-flavored markdown for the master table, for the README to mirror. */
export function methodologyMarkdownTable(): string {
  const header = `| ${methodologyColumns.join(" | ")} |`;
  const divider = `| ${methodologyColumns.map(() => "---").join(" | ")} |`;
  const rows = methodologyRows.map((row) => `| ${[
    cell(row.problem),
    cell(row.today),
    cell(row.tool),
    cell(row.marrow),
    `[${cell(row.live.label)}](${row.live.href.startsWith("http") ? "" : SITE_URL}${row.live.href})`,
  ].join(" | ")} |`);
  return [header, divider, ...rows].join("\n");
}
