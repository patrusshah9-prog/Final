import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import ProductCard from "@/components/ProductCard";
import OffersSection from "@/components/OffersSection";
import ClaimableOfferSection from "@/components/ClaimableOfferSection";
import HomeMessagesButton from "@/components/HomeMessagesButton";
import { EmptyState } from "@/components/Feedback";
import type { Product } from "@/types/database";
import ReferralSection from "@/components/ReferralSection";
import HowToPlayInstructions from "@/components/HowToPlayInstructions";
import HomeLoginDetailsButton from "@/components/HomeLoginDetailsButton";

import {
  FaFacebookF,
  FaInstagram,
  FaTwitter,
  FaTiktok,
  FaTelegramPlane,
  FaDiscord,
  FaYoutube,
  FaWhatsapp,
} from "react-icons/fa";
import { FaXTwitter } from "react-icons/fa6";

type SocialLink = {
  id: string;
  platform_name: string;
  url: string;
  icon: string;
  display_order: number;
};

/* Premium section heading: eyebrow + serif title + gold ornament. */
function SectionHeading({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="mb-8 text-center">
      <p className="section-eyebrow">{eyebrow}</p>
      <h2 className="brand-title mt-2 text-3xl text-white sm:text-4xl">
        {title}
      </h2>
      <div className="section-ornament" />
      {subtitle && (
        <p className="mx-auto mt-4 max-w-2xl text-sm text-gray-400">
          {subtitle}
        </p>
      )}
    </div>
  );
}

export default async function HomePage() {
  // The landing page must always render, even if Supabase is temporarily
  // unreachable or the env vars are missing on the host — the hero and
  // static sections don't depend on the database.
  let products: unknown = null;
  let socialLinks: SocialLink[] | null = null;

  try {
    const supabase = await createClient();

    const [productsResult, socialResult] = await Promise.all([
      supabase
        .from("products")
        .select("id, name, image_url, offer")
        .eq("enabled", true)
        .order("display_order", { ascending: true }),
      supabase
        .from("social_links")
        .select("id, platform_name, url, icon, display_order")
        .eq("enabled", true)
        .order("display_order", { ascending: true }),
    ]);

    products = productsResult.data;
    socialLinks = (socialResult.data as SocialLink[]) ?? null;
  } catch (error) {
    console.error("[home] could not load data from Supabase:", error);
  }

  const list = (products as Product[]) ?? [];

  function getSocialIcon(icon: string) {
    switch (icon.toLowerCase()) {
      case "facebook":
        return <FaFacebookF />;
      case "instagram":
        return <FaInstagram />;
      case "twitter":
        return <FaTwitter />;
      case "x":
        return <FaXTwitter />;
      case "tiktok":
        return <FaTiktok />;
      case "telegram":
        return <FaTelegramPlane />;
      case "discord":
        return <FaDiscord />;
      case "youtube":
        return <FaYoutube />;
      case "whatsapp":
        return <FaWhatsapp />;
      default:
        return null;
    }
  }

  return (
    <div className="space-y-20 py-4">
      {/* ===================== HERO ===================== */}
      <section className="relative h-[560px] animate-fade-in overflow-hidden rounded-3xl border border-white/10 shadow-lux-card sm:h-[620px]">
        {/* Whale backdrop — slow cinematic drift over a deep-ocean gradient */}
        <img
          src="/whale-hero.webp"
          alt="A blue whale gliding through the deep ocean"
          className="absolute inset-0 h-full w-full animate-whale-drift object-cover object-[66%_center] will-change-transform"
          aria-hidden="true"
        />

        {/* Legibility + depth layers */}
        <div className="hero-scrim pointer-events-none absolute inset-0" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-ocean-400/20 via-ocean-500/5 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-base-950 via-base-950/60 to-transparent" />

        {/* Ambient gold + ocean glow, slowly drifting */}
        <div className="pointer-events-none absolute -left-24 top-1/3 h-72 w-72 animate-gradient-shift rounded-full bg-ocean-500/20 blur-[120px]" />
        <div className="pointer-events-none absolute -right-16 bottom-10 h-72 w-72 animate-gradient-shift rounded-full bg-accent-500/10 blur-[120px]" />

        {/* Rising bubbles */}
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden"
          aria-hidden="true"
        >
          <span
            className="absolute bottom-[-40px] left-[7%] h-3 w-3 animate-bubble-rise rounded-full border border-ocean-300/50 bg-ocean-300/10"
            style={{ animationDelay: "0s", animationDuration: "17s" }}
          />
          <span
            className="absolute bottom-[-40px] left-[18%] h-1.5 w-1.5 animate-bubble-rise rounded-full border border-ocean-300/50 bg-ocean-300/10"
            style={{ animationDelay: "3s", animationDuration: "13s" }}
          />
          <span
            className="absolute bottom-[-40px] left-[31%] h-2 w-2 animate-bubble-rise rounded-full border border-ocean-300/40 bg-ocean-300/10"
            style={{ animationDelay: "6s", animationDuration: "19s" }}
          />
          <span
            className="absolute bottom-[-40px] left-[58%] h-2.5 w-2.5 animate-bubble-rise rounded-full border border-ocean-300/40 bg-ocean-300/10"
            style={{ animationDelay: "1.5s", animationDuration: "15s" }}
          />
          <span
            className="absolute bottom-[-40px] left-[76%] h-1.5 w-1.5 animate-bubble-rise rounded-full border border-ocean-300/50 bg-ocean-300/10"
            style={{ animationDelay: "4.5s", animationDuration: "12s" }}
          />
          <span
            className="absolute bottom-[-40px] left-[90%] h-3 w-3 animate-bubble-rise rounded-full border border-ocean-300/40 bg-ocean-300/10"
            style={{ animationDelay: "8s", animationDuration: "20s" }}
          />
        </div>

        <div className="relative z-10 flex h-full flex-col items-center justify-center px-4 text-center sm:px-6">
          {/* Eyebrow with gold rules */}
          <div className="flex items-center gap-4">
            <span className="h-px w-10 bg-gradient-to-r from-transparent to-accent-400/70 sm:w-16" />
            <p className="section-eyebrow">Welcome Aboard</p>
            <span className="h-px w-10 bg-gradient-to-l from-transparent to-accent-400/70 sm:w-16" />
          </div>

          <h1 className="brand-title mt-5 text-5xl leading-[1.05] text-white sm:text-7xl">
            <span className="text-glow-ocean text-ocean-300">Blue Whale</span>
            <br />
            <span className="gold-foil-text">Casino</span>
          </h1>

          <p className="mt-6 max-w-xl text-sm font-medium uppercase tracking-[0.35em] text-gray-300 sm:text-base">
            Dive. Play. <span className="text-accent-300">Win Big.</span>
          </p>

          {/* Glass CTA row */}
          <div className="mt-9 flex flex-col items-center gap-4 sm:flex-row">
            <Link
              href="/submit"
              className="btn-primary px-9 py-3.5 text-base"
            >
              Deposit &amp; Play
            </Link>

            <Link
              href="/request"
              className="btn-secondary px-8 py-3.5 text-base"
            >
              Request Cashout
            </Link>
          </div>

          <div className="mt-4 min-h-[42px]">
            <HomeMessagesButton />
          </div>
        </div>

        {/* Trust strip */}
        <div className="absolute inset-x-0 bottom-0 z-10 border-t border-white/10 bg-base-950/40 backdrop-blur-md">
          <div className="mx-auto grid max-w-4xl grid-cols-3 divide-x divide-white/10 px-4 py-4">
            {[
              { k: "Instant", v: "Signups" },
              { k: "24/7", v: "Support" },
              { k: "Secure", v: "Cashouts" },
            ].map((t) => (
              <div key={t.v} className="px-2 text-center">
                <p className="font-display text-lg text-accent-300 sm:text-2xl">
                  {t.k}
                </p>
                <p className="text-[0.65rem] uppercase tracking-[0.25em] text-gray-400 sm:text-xs">
                  {t.v}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <HowToPlayInstructions />
      <HomeLoginDetailsButton />

      {/* Quick actions */}
      <div className="flex flex-wrap justify-center gap-4">
        <Link
          href="/request"
          className="btn-primary px-6 py-3"
        >
          Request Cashout
        </Link>

        <Link
          href="/request-rules"
          className="btn-secondary px-6 py-3"
        >
          Cashout Rules
        </Link>
      </div>

      <ClaimableOfferSection />
      <OffersSection />

      {/* ===================== REFER A FRIEND ===================== */}
      <section>
        <SectionHeading
          eyebrow="Earn As You Grow"
          title="Refer a Friend"
          subtitle="Share your personal link and earn a referral bonus once your friend makes their first deposit."
        />

        <ReferralSection />
      </section>

      {/* ===================== PLATFORMS ===================== */}
      <section>
        <SectionHeading
          eyebrow="Choose Your Arena"
          title="Our Platforms"
          subtitle="Pick a game, deposit and play — every platform is loaded and ready."
        />

        {list.length === 0 ? (
          <EmptyState
            title="No platforms available"
            description="Please check back soon — new offers are added regularly."
          />
        ) : (
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
            {list.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </section>

      <div className="flex justify-center">
        <Link
          href="/game-links"
          className="btn-secondary px-8 py-3"
        >
          View All Game Links
        </Link>
      </div>

      {/* ===================== CONNECT ===================== */}
      {socialLinks && socialLinks.length > 0 && (
        <section className="glass-panel px-6 py-12 text-center">
          <p className="section-eyebrow">Stay In The Loop</p>
          <h2 className="brand-title mt-2 text-3xl text-white">
            Connect With Us
          </h2>
          <div className="section-ornament" />

          <p className="mx-auto mt-4 max-w-md text-sm text-gray-400">
            Follow Blue Whale Casino for the latest offers, game drops and
            jackpot alerts.
          </p>

          <div className="mt-8 flex flex-wrap justify-center gap-4">
            {socialLinks.map((social) => {
              const icon = getSocialIcon(social.icon);

              if (!icon) return null;

              return (
                <a
                  key={social.id}
                  href={social.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={social.platform_name}
                  title={social.platform_name}
                  className="group flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-lg text-gray-300 backdrop-blur-sm transition-all duration-300 hover:-translate-y-1 hover:border-accent-400 hover:text-accent-300 hover:shadow-gold-glow"
                >
                  <span className="transition-transform duration-300 group-hover:scale-110">
                    {icon}
                  </span>
                </a>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
