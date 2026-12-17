import type { NextConfig } from "next";
import { resolve } from "node:path";

// The bot's source lives one directory up (../src). Making it part of
// Turbopack's root lets server routes import the shared Zod schema and the
// SQLite layer directly — one source of truth for settings and storage.
const repoRoot = resolve(process.cwd(), "..");

const securityHeaders = [
  // Don't let the browser guess a content type that differs from what the
  // server declared (prevents MIME-sniffing XSS).
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Don't let other sites frame this panel (clickjacking).
  { key: "X-Frame-Options", value: "DENY" },
  // Only send the Referer to same-origin (the panel has no external links).
  { key: "Referrer-Policy", value: "same-origin" },
  // The panel has no need for camera, mic, geolocation or notifications.
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), notifications=()",
  },
  // No cross-origin embedding needed; same-origin scripts/styles only.
  // 'unsafe-inline' on style/script is required by Next.js (hydration data
  // and React inline styles); the fonts stylesheet comes from Google.
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "img-src 'self' data:",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "script-src 'self' 'unsafe-inline'",
      "connect-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com",
      "font-src https://fonts.gstatic.com",
      "base-uri 'none'",
    ].join("; "),
  },
  // Localhost runs on http, so HSTS is only meaningful behind TLS. Sent
  // anyway (harmless on http) so a reverse-proxied or tunneled setup is
  // covered; max-age is low so a mistake is easy to undo.
  { key: "Strict-Transport-Security", value: "max-age=300; includeSubDomains" },
];

const config: NextConfig = {
  reactStrictMode: true,
  experimental: { externalDir: true },
  turbopack: { root: repoRoot },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default config;
