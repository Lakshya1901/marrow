import type { Metadata } from "next";
import { SITE } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = {
  title: `Marrow | ${SITE.headline}`,
  description: `${SITE.tagline} ${SITE.description}`,
  openGraph: { title: `Marrow | ${SITE.headline}`, description: `${SITE.tagline} ${SITE.description}`, url: "https://usemarrow.web.app/" },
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
