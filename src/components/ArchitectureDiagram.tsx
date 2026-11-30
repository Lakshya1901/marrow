import type { CSSProperties } from "react";

export interface DiagramSpec {
  name: string;
  title: string;
  alt: string;
  caption: string;
  width: number;
  height: number;
}

/** A diagram rendered from docs/diagrams/<name>.mmd by `npm run diagrams`, with light and dark variants. */
export function ArchitectureDiagram({ name, title, alt, caption, width, height }: DiagramSpec) {
  const light = `/diagrams/${name}-light.svg`;
  return <figure className="space-y-2">
    <h3 className="font-semibold">{title}</h3>
    <div className="overflow-x-auto border border-rule bg-paper p-2" tabIndex={0} role="region" aria-label={`${title}, scroll sideways on small screens`}>
      <a href={light} target="_blank" rel="noreferrer" className="block w-fit">
        <picture>
          <source srcSet={`/diagrams/${name}-dark.svg`} media="(prefers-color-scheme: dark)" />
          <img src={light} alt={alt} width={width} height={height} className="h-auto w-[44rem] max-w-none sm:w-full sm:max-w-[var(--diagram-width)]" style={{ "--diagram-width": `${width}px` } as CSSProperties} loading="lazy" />
        </picture>
      </a>
    </div>
    <figcaption className="text-sm text-muted">{caption} <a href={light} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-action underline underline-offset-4">Open full size</a></figcaption>
  </figure>;
}
