import Link from "next/link";
import { judgingMap, methodologyColumns, methodologyRows, type LiveLink } from "@/data/methodology";

/** Renders `code` spans written with backticks in the data file. */
function Inline({ text }: { text: string }) {
  return text.split("`").map((part, index) => index % 2
    ? <code key={index} className="break-words rounded-sm bg-sheet px-1 py-0.5 text-[0.85em]">{part}</code>
    : part);
}

function SiteLink({ link }: { link: LiveLink }) {
  return <Link href={link.href} className="inline-flex min-h-11 items-center text-action underline underline-offset-4">{link.label}</Link>;
}

const scrollRegion = "mt-3 overflow-x-auto border border-rule bg-paper";

export function MethodologyTable() {
  return <>
    <p className="mt-2 text-sm text-muted sm:hidden">Scroll the table sideways to see every column.</p>
    <div className={scrollRegion} tabIndex={0} role="region" aria-label="What Firebase changed, scroll for more columns">
      <table className="w-full min-w-[60rem] border-collapse text-left text-sm leading-relaxed">
        <caption className="sr-only">Nine patient problems, how each is handled today, the Firebase tool Marrow uses, and where to see it live</caption>
        <thead className="border-b border-rule bg-sheet">
          <tr>{methodologyColumns.map((column) => <th key={column} scope="col" className="px-3 py-2 font-semibold">{column}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-rule">
          {methodologyRows.map((row) => <tr key={row.problem}>
            <th scope="row" className="w-[17%] px-3 py-3 align-top font-semibold">{row.problem}</th>
            <td className="w-[17%] px-3 py-3 align-top text-muted">{row.today}</td>
            <td className="w-[17%] px-3 py-3 align-top"><Inline text={row.tool} /></td>
            <td className="w-[29%] px-3 py-3 align-top">{row.marrow}</td>
            <td className="w-[20%] px-3 py-1 align-top"><SiteLink link={row.live} /></td>
          </tr>)}
        </tbody>
      </table>
    </div>
  </>;
}

export function JudgingTable() {
  return <div className={scrollRegion} tabIndex={0} role="region" aria-label="Where to see each judging criterion, scroll for more columns">
    <table className="w-full min-w-[32rem] border-collapse text-left text-sm leading-relaxed">
      <caption className="sr-only">Where to see each judging criterion</caption>
      <thead className="border-b border-rule bg-sheet">
        <tr><th scope="col" className="px-3 py-2 font-semibold">Criterion</th><th scope="col" className="px-3 py-2 font-semibold">Where to see it</th><th scope="col" className="px-3 py-2 font-semibold">Go there</th></tr>
      </thead>
      <tbody className="divide-y divide-rule">
        {judgingMap.map((row) => <tr key={row.criterion}>
          <th scope="row" className="w-[22%] px-3 py-3 align-top font-semibold">{row.criterion}</th>
          <td className="px-3 py-3 align-top"><Inline text={row.where} /></td>
          <td className="w-[24%] px-3 py-1 align-top">{row.links.map((link) => <div key={link.href}><SiteLink link={link} /></div>)}</td>
        </tr>)}
      </tbody>
    </table>
  </div>;
}
