export function formatMoney(minor: number, currency: string): string {
  const symbol =
    currency === "USD"
      ? "$"
      : currency === "AUD"
        ? "A$"
        : currency === "CAD"
          ? "CA$"
          : currency === "EUR"
            ? "€"
            : currency === "GBP"
              ? "£"
              : currency === "NZD"
                ? "NZ$"
                : currency === "SGD"
                  ? "S$"
                  : currency === "INR"
                    ? "₹"
                    : `${currency} `;
  return `${symbol}${(minor / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
