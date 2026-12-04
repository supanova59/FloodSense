import "./globals.css";
import "leaflet/dist/leaflet.css";
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import AppProvider from "../components/AppProvider";
import I18nProvider from "../components/I18n";
import AppShell from "../components/AppShell";
import { THEME_BOOT_SCRIPT } from "../lib/theme";

// Variable fonts (Latin subset) kept in app/fonts under the SIL Open Font
// Licence and served from this site: the build needs no download from Google
// and visitors' browsers make no request to Google.
const body = localFont({
  src: "./fonts/dm-sans-latin.woff2",
  weight: "400 700",
  variable: "--font-body",
  display: "swap",
});
const heading = localFont({
  src: "./fonts/manrope-latin.woff2",
  weight: "400 800",
  variable: "--font-heading",
  display: "swap",
});

const siteUrl = process.env.URL || "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  applicationName: "FloodSense",
  title: {
    default: "FloodSense | Urban Flood Intelligence",
    template: "%s · FloodSense",
  },
  description:
    "FloodSense prototype — Bengaluru flood risk monitoring, scenario exploration, community observations and route insights.",
  openGraph: {
    type: "website",
    siteName: "FloodSense",
    title: "FloodSense | Urban Flood Intelligence",
    description:
      "Bengaluru flood risk, community observations and route comparison in one prototype.",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#101d30" };

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${body.variable} ${heading.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body>
        <I18nProvider>
          <AppProvider>
            <AppShell>{children}</AppShell>
          </AppProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
