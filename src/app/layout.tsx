import type { Metadata, Viewport } from "next";
import { ServiceWorkerRegistration } from "@/components/ServiceWorkerRegistration";
import { SITE } from "@/lib/site";
import "./globals.css";

const title = `Marrow | ${SITE.headline}`;
const description = `${SITE.tagline} ${SITE.description}`;

// Inner pages already write their own "Page | Marrow" titles, so no template is applied here.
export const metadata: Metadata = {
  metadataBase: new URL("https://usemarrow.web.app"),
  title,
  description,
  manifest: "/manifest.webmanifest",
  icons: { apple: "/apple-touch-icon.png" },
  openGraph: {
    title,
    description,
    url: "/",
    siteName: "Marrow",
    type: "website",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Marrow: save on medical bills and keep them private" }],
  },
  twitter: { card: "summary_large_image", title, description, images: ["/og.png"] },
};

export const viewport: Viewport = { themeColor: "#633d37" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        {children}
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
