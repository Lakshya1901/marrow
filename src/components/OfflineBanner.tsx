"use client";

import { useOnline } from "@/lib/use-online";

export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <p role="status" className="mt-4 border-l-2 border-brand bg-sheet px-4 py-2 text-sm wrap-anywhere">
      You’re offline. Marrow still checks your bill on this device. Online AI help will come back when you reconnect.
    </p>
  );
}
