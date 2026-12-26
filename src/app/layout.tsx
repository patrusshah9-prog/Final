import type { Metadata } from "next";
import { headers } from "next/headers";
import { DM_Serif_Display, Montserrat } from "next/font/google";
import "./globals.css";

const montserrat = Montserrat({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const dmSerifDisplay = DM_Serif_Display({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-display",
  display: "swap",
});

import Header from "@/components/Header";
import Footer from "@/components/Footer";
import NotificationProvider from "@/components/notifications/NotificationProvider";
import NotificationToastStack from "@/components/notifications/NotificationToastStack";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";
import PushSubscriptionManager from "@/components/PushSubscriptionManager";
import { getCurrentProfile } from "@/lib/supabase/authz";
import { getSupabasePublicConfig } from "@/lib/supabase/env";
import InAppBrowserPrompt from "@/components/InAppBrowserPrompt";
import NavigationLoadingBar from "@/components/NavigationLoadingBar";

export const dynamic = "force-dynamic";

const siteUrl = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://www.bluewhalecasino.com"
).replace(/\/$/, "");

const siteDescription =
  "Blue Whale Casino — dive into the deep and play your favourite games in one place.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Blue Whale Casino",
    template: "%s",
  },
  description: siteDescription,
  applicationName: "Blue Whale Casino",
  openGraph: {
    title: "Blue Whale Casino",
    description: siteDescription,
    siteName: "Blue Whale Casino",
    type: "website",
    url: siteUrl,
    images: [
      {
        url: "/whale-hero.webp",
        width: 2048,
        height: 864,
        alt: "Blue Whale Casino — a blue whale gliding through the deep ocean",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Blue Whale Casino",
    description: siteDescription,
    images: ["/whale-hero.webp"],
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // If the Supabase keys were not provided at build time (e.g. they are
  // missing from the hosting dashboard's environment variables), render a
  // short setup screen instead of crashing every route with a 500.
  const { isConfigured } = getSupabasePublicConfig();

  if (!isConfigured) {
    return (
      <html lang="en" className="dark">
        <body>
          <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-5 py-12">
            <p className="text-6xl" aria-hidden="true">
              🐋
            </p>

            <h1 className="brand-title mt-4 text-3xl font-bold text-ocean-300">
              Blue Whale Casino
            </h1>

            <p className="mt-2 text-lg font-semibold text-accent-400">
              Almost there — setup required
            </p>

            <p className="mt-4 text-sm leading-relaxed text-gray-300">
              The site is deployed, but it cannot reach its database because
              the Supabase environment variables were not found at build time.
              Add the variables below in your hosting dashboard (Vercel →
              Project → Settings → Environment Variables) for the{" "}
              <strong>Production</strong> and <strong>Preview</strong>{" "}
              environments, then redeploy:
            </p>

            <ul className="mt-4 space-y-1 rounded-xl border border-base-600/60 bg-base-900/70 p-4 font-mono text-xs text-ocean-300 sm:text-sm">
              <li>NEXT_PUBLIC_SUPABASE_URL</li>
              <li>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</li>
              <li>SUPABASE_SERVICE_ROLE_KEY</li>
              <li>NEXT_PUBLIC_VAPID_PUBLIC_KEY</li>
              <li>VAPID_PRIVATE_KEY</li>
              <li>NEXT_PUBLIC_SITE_URL</li>
            </ul>

            <p className="mt-4 text-xs text-gray-500">
              Tip: values must not contain quotes, spaces or line breaks. A
              redeploy is required after adding or changing variables.
            </p>
          </main>
        </body>
      </html>
    );
  }

  const initialProfile = await getCurrentProfile();

  const headerStore = await headers();
  const userAgent = headerStore.get("user-agent") || "";

  const initialIsAppleBrowser =
    /iPhone|iPad|iPod/i.test(userAgent);

  return (
    <html lang="en" className={`dark ${montserrat.variable} ${dmSerifDisplay.variable}`}>
      <body className="font-sans">
        <NavigationLoadingBar />
        <InAppBrowserPrompt />
        <ServiceWorkerRegister />

        <PushSubscriptionManager
          initialProfile={initialProfile}
          initialIsAppleBrowser={initialIsAppleBrowser}
        />

        <NotificationProvider>
          <Header initialProfile={initialProfile} />

          <main className="mx-auto min-h-screen max-w-6xl px-4 pb-16 pt-4 sm:px-6">
            {children}
          </main>

          <Footer />
          <NotificationToastStack />
        </NotificationProvider>
      </body>
    </html>
  );
}