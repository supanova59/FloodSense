import "./globals.css";
import "leaflet/dist/leaflet.css";
import type { Metadata, Viewport } from "next";
import { DM_Sans, Manrope } from "next/font/google";
import AppProvider from "../components/AppProvider";
import I18nProvider from "../components/I18n";
import AppShell from "../components/AppShell";
import { THEME_BOOT_SCRIPT } from "../lib/theme";

// Downloaded at build time and served from this site: no request to Google
// when a visitor loads the page, and no flash of fallback text.
const body = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
  display: "swap",
});
const heading = Manrope({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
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
