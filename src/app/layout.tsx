import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Marrow | Make sense of your medical bill",
  description:
    "Review your medical bill privately, find charges worth questioning, and draft a message to your billing office.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        {children}
      </body>
    </html>
  );
}
