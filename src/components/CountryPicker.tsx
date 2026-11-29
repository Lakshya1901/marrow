"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { getCountryCatalog, searchCountryCatalog } from "@/lib/pricing/countries";

export function CountryPicker({ selectedCountryCode, onSelectCountry, onClose }: {
  selectedCountryCode: string | null;
  onSelectCountry: (countryCode: string) => void;
  onClose: () => void;
}) {
  const countries = useMemo(() => getCountryCatalog(), []);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const activeOption = useRef<HTMLLIElement>(null);
  const id = useId();
  const matches = useMemo(() => searchCountryCatalog(query, countries), [query, countries]);

  useEffect(() => { input.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => { activeOption.current?.scrollIntoView({ block: "nearest" }); }, [activeIndex]);

  function handleKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    } else if (event.key === "Enter" && matches[activeIndex]) {
      event.preventDefault();
      onSelectCountry(matches[activeIndex].code);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((index) => Math.max(0, Math.min(matches.length - 1, index + step)));
    }
  }

  return (
    <div className="my-2 max-w-lg overflow-hidden rounded-sm border border-rule bg-paper">
      <input ref={input} type="search" role="combobox" aria-label="Search countries" aria-expanded="true"
        aria-controls={id} aria-autocomplete="list" aria-activedescendant={matches[activeIndex] ? `${id}-${matches[activeIndex].code}` : undefined}
        value={query} onChange={(event) => { setQuery(event.target.value); setActiveIndex(0); }}
        onKeyDown={handleKey} placeholder="Search countries" className="block min-h-12 w-full border-b border-rule bg-sheet px-4 text-sm placeholder:text-muted" />
      <ul id={id} role="listbox" aria-label="Countries of care" className="max-h-[15.25rem] overflow-auto pb-1">
        {matches.map((country, index) => (
          <li id={`${id}-${country.code}`} key={country.code} ref={index === activeIndex ? activeOption : null}
            role="option" aria-selected={country.code === selectedCountryCode} onClick={() => onSelectCountry(country.code)}
            className={`flex min-h-12 flex-col justify-center px-4 py-1.5 cursor-pointer text-sm hover:bg-sheet ${index === activeIndex ? "bg-sheet" : ""}`}>
            <span className="font-medium">{country.name}</span>
            <span className="block text-xs text-muted">{country.status === "bill_review_only" ? "Bill review only" : country.pricingScopeLabel}</span>
          </li>
        ))}
      </ul>
      {matches.length === 0 && <p role="status" className="px-4 py-3 text-sm text-muted">No country found. Try a different name.</p>}
    </div>
  );
}
