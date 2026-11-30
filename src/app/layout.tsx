import type { Metadata, Viewport } from "next";
import { Playfair_Display, DM_Sans, DM_Mono } from "next/font/google";
import "./globals.css";
import { SITE_URL } from "@/lib/site";

const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["700", "900"],
  style: ["normal", "italic"],
  variable: "--font-display",
  display: "swap",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-body",
  display: "swap",
});

const dmMono = DM_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Groomee - On-demand Beauty in Abuja",
    template: "%s | Groomee",
  },
  description:
    "Vetted hair, makeup, nails, lashes & barbing professionals delivered to your door in Abuja. No salon run. No traffic. Book in 60 seconds.",
  keywords: [
    "home service beauty Abuja",
    "makeup artist Abuja",
    "home service braids Abuja",
    "nail technician Abuja",
    "on-demand beauty Nigeria",
    "beauty at home Abuja",
    "home service barber Abuja",
    "lash extensions Abuja",
    "mobile hairstylist Abuja",
    "bridal makeup Abuja",
    "knotless braids Abuja",
    "gel nails at home Abuja",
    "Groomee",
  ],
  authors: [{ name: "Groomee" }],
  creator: "Groomee",
  publisher: "Groomee",
  // Search engine ownership checks. Paste the codes from Google Search
  // Console and Bing Webmaster Tools into Render; no code change needed.
  verification: {
    ...(process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : {}),
    ...(process.env.BING_SITE_VERIFICATION ? { other: { "msvalidate.01": process.env.BING_SITE_VERIFICATION } } : {}),
  },
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Groomee",
  },
  openGraph: {
    type: "website",
    locale: "en_NG",
    url: SITE_URL,
    siteName: "Groomee",
    title: "Groomee - Your beauty pro, at your door, right now",
    description:
      "Vetted beauty professionals delivered to your door in Abuja. Hair, makeup, nails, lashes & barbing. Book in 60 seconds.",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "Groomee - On-demand beauty professionals in Abuja",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Groomee - On-demand Beauty in Abuja",
    description:
      "Book a vetted beauty pro in 60 seconds. Delivered to your door in Abuja.",
    images: ["/opengraph-image"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  category: "beauty",
  metadataBase: new URL(
    SITE_URL,
  ),
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  themeColor: "#014342",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${playfair.variable} ${dmSans.variable} ${dmMono.variable}`}>
      <head>
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta
          name="apple-mobile-web-app-status-bar-style"
          content="black-translucent"
        />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="msapplication-TileColor" content="#014342" />
        <meta
          name="msapplication-TileImage"
          content="/icons/icon-144x144.png"
        />
        <meta name="msapplication-tap-highlight" content="no" />
      </head>
      <body
        style={{
          fontFamily: "var(--font-body), 'DM Sans', sans-serif",
          background: "#f7f5f0",
          color: "#0a0a0a",
          WebkitFontSmoothing: "antialiased",
          MozOsxFontSmoothing: "grayscale",
          minHeight: "100vh",
          overflowX: "hidden",
          margin: 0,
          padding: 0,
        }}
      >
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[200] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:shadow-lg">Skip to content</a>
        <main id="main">{children}</main>
        <script
          dangerouslySetInnerHTML={{
            // In production: register the PWA SW. In development: actively
            // unregister any leftover SW + flush its caches so stale dev
            // chunks can't survive a rebuild (was causing hydration crashes
            // on /profile after the dev server rotated chunk hashes).
            __html:
              process.env.NODE_ENV === "production"
                ? `if("serviceWorker"in navigator){window.addEventListener("load",()=>{navigator.serviceWorker.register("/sw.js")})}`
                : `if("serviceWorker"in navigator){navigator.serviceWorker.getRegistrations().then(rs=>rs.forEach(r=>r.unregister()));if(self.caches){caches.keys().then(ks=>ks.forEach(k=>caches.delete(k)))}}`,
          }}
        />
      </body>
    </html>
  );
}
