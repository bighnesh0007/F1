import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/unbounded";
import "@fontsource/geist-mono/400.css";
import "@fontsource/geist-mono/500.css";
import "./globals.css";
import { ClerkProvider } from "@clerk/nextjs";
import { Providers } from "./providers";
import { clerkEnabled } from "@/lib/clerk";

export const metadata: Metadata = {
  title: { default: "F1 Live", template: "%s · F1 Live" },
  description: "Live Formula 1 timing, track map, race alerts, schedule, standings, replays and a predict-and-play game — all from real data.",
  applicationName: "F1 Live",
  appleWebApp: { capable: true, title: "F1 Live", statusBarStyle: "black-translucent" },
  keywords: ["Formula 1", "F1", "live timing", "race tracker", "F1 schedule", "F1 standings", "F1 replay"],
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    siteName: "F1 Live",
    title: "F1 Live — real-time Formula 1 companion",
    description: "Live timing, track map, race alerts, schedule, standings, replays and a predict-and-play game.",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f3ef" },
    { media: "(prefers-color-scheme: dark)", color: "#0e0d10" },
  ],
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://api.jolpi.ca" />
        <link rel="preconnect" href="https://livetiming.formula1.com" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebApplication",
              name: "F1 Live",
              url: "https://f1.bighnesh.space",
              applicationCategory: "SportsApplication",
              operatingSystem: "Any",
              description: "Live Formula 1 timing, track map, race alerts, schedule, standings, replays and a predict-and-play game.",
              offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
            }),
          }}
        />
        {/* Apply the saved theme before first paint to avoid a flash. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var s=JSON.parse(localStorage.getItem("f1live.settings")||"{}");var r=document.documentElement;if(s.theme&&s.theme!=="system")r.setAttribute("data-theme",s.theme);if(s.colourBlind)r.setAttribute("data-cb","");if(s.reduceMotion)r.setAttribute("data-reduce-motion","")}catch(e){}`,
          }}
        />
      </head>
      <body>
        {clerkEnabled ? (
          <ClerkProvider
            signInUrl="/sign-in"
            signUpUrl="/sign-up"
            appearance={{ variables: { colorPrimary: "#e10600", borderRadius: "0.75rem", fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif", fontFamilyButtons: "Unbounded Variable, Inter Variable, ui-sans-serif, system-ui, sans-serif" } }}
          >
            <Providers>{children}</Providers>
          </ClerkProvider>
        ) : (
          <Providers>{children}</Providers>
        )}
      </body>
    </html>
  );
}
