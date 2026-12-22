import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

const DESCRIPTION =
  "Find bedspaces, solo rooms and apartments in Calamba, Laguna by travel time to Nuvali, Tagaytay or Manila. All-in prices, live bed availability, no reservation fees.";

// Absolute base for link previews (Facebook, Messenger). Set NEXT_PUBLIC_SITE_URL to the real domain in production.
const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Vouch · Rooms & bedspaces in Calamba by commute time",
  description: DESCRIPTION,
  openGraph: {
    type: "website",
    siteName: "Vouch",
    locale: "en_PH",
    title: "Vouch · Find a room in Calamba by commute time",
    description: DESCRIPTION,
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#F9FAFB",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${jakarta.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-surface text-ink">{children}</body>
    </html>
  );
}
