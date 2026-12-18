import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "2e3grams · control",
  description: "Settings, runtime data and logs for the 2e3grams Telegram companion",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* Self-hosted (audit #56): no cross-origin round-trip to Google before
            text can render, and no third-party dependency when offline. */}
        <link rel="stylesheet" href="/fonts/fonts.css" />
      </head>
      <body>{children}</body>
    </html>
  );
}
