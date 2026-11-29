import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Marrow | Check your medical bill",
  description:
    "Check your medical bill privately and get a question to ask about the charges.",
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
