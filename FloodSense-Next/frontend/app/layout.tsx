import "./globals.css";
import "leaflet/dist/leaflet.css";
import type { Metadata, Viewport } from "next";
import AppProvider from "../components/AppProvider";
import AppShell from "../components/AppShell";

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
    <html lang="en">
      <body>
        <AppProvider>
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
