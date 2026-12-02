import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// No locale-prefixed URLs: the language lives in a cookie (see src/i18n/request.ts), so routes stay /planner, /editor…
const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// Basic security headers on every response (audit, Dec 2026).
const baseHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
];

// Our pages may only be framed by Venuria itself (stops clickjacking on login and the planner area).
// The guest RSVP page is the exception: planners embed it in an <iframe> on their own websites (src/lib/rsvpEmbed.ts).
const noFraming = [
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [
      { source: "/:path*", headers: baseHeaders },
      { source: "/:path((?!rsvp/).*)", headers: noFraming },
    ];
  },
};

export default withNextIntl(nextConfig);
