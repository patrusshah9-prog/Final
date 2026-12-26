"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useNotifications } from "@/components/notifications/NotificationProvider";
import NotificationBell from "@/components/notifications/NotificationBell";
import type { Profile, SubAgent } from "@/types/database";

const CUSTOMER_LINKS = [
  { href: "/", label: "🏠 Home" },
  { href: "/submit", label: "🎮 Play Now" },
  { href: "/login-details", label: "🔐 Login Details" },
  { href: "/game-links", label: "🎮 Game Links" },
  { href: "/request", label: "🤑 Request Cashout" },
  { href: "/request-rules", label: "💲 Cashout Rules" },
  { href: "/#offers", label: "🎁 Offers" },
  { href: "/messages", label: "💬 Messages" },
  { href: "/notifications", label: "🔔 Notifications" },
  { href: "/history", label: "📜 History" },
  { href: "/profile", label: "👤 Profile" },
];

const ADMIN_LINKS = [
  // Emoji menu items
  { href: "/backend_details", label: "🔐 Backend Details" },
  { href: "/admin/offer-claims", label: "🎁 FREEPLAYS" },
  { href: "/admin/referrals", label: "👥 Referrals" },
  { href: "/admin/submissions", label: "📥 Recent Deposits" },
  { href: "/admin/login-details", label: "🔐 Login Details" },
  { href: "/admin/requests", label: "💸 Cashout Requests" },
  { href: "/admin/messages", label: "💬 Messages" },
  { href: "/notifications", label: "🔔 Notifications" },
  { href: "/admin/notifications", label: "📢 Send Notifications" },

  // Non-emoji menu items
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/products", label: "Platforms" },
  { href: "/admin/game-links", label: "Game Links" },
  { href: "/admin/payment-methods", label: "Payment Methods" },
  { href: "/admin/social-links", label: "Social Links" },
  { href: "/admin/offers", label: "Offers" },
  { href: "/admin/customers", label: "Customers" },
  { href: "/admin/request-methods", label: "Update Cashout Methods" },
  { href: "/admin/request-rules", label: "Update Cashout Rules" },
  { href: "/admin/sub-agents", label: "Sub Agents" },
  { href: "/admin/audit-logs", label: "Audit Logs" },
  { href: "/admin/settings", label: "Settings" },
];

function subAgentLinks(agent: SubAgent) {
  const links = [
    // Emoji menu items
    { href: "/notifications", label: "🔔 Notifications" },
  ];

  if (agent.permissions.includes("manage_submissions")) {
    links.push({
      href: "/sub-agent/submissions",
      label: "📥 Recent Deposits",
    });

    links.push({
      href: "/sub-agent/login-details",
      label: "🔐 Login Details",
    });
  }

  if (agent.permissions.includes("manage_requests")) {
    links.push({
      href: "/sub-agent/requests",
      label: "💸 Cashout Requests",
    });
  }

  if (agent.permissions.includes("manage_offer_claims")) {
    links.push({
      href: "/sub-agent/offer-claims",
      label: "🎁 Special Offer Claims",
    });
  }

  if (agent.permissions.includes("manage_backend_details")) {
    links.push({
      href: "/backend_details",
      label: "🔐 Backend Details",
    });
  }

  if (agent.permissions.includes("manage_messages")) {
    links.push({
      href: "/sub-agent/messages",
      label: "💬 Messages",
    });
  }

  if (agent.permissions.includes("manage_notifications")) {
    links.push({
      href: "/sub-agent/notifications",
      label: "📢 Send Notifications",
    });
  }

  // Non-emoji menu items
  links.push({
    href: "/sub-agent/dashboard",
    label: "Dashboard",
  });

  if (agent.permissions.includes("manage_products")) {
    links.push({
      href: "/sub-agent/products",
      label: "Platforms",
    });

    if (agent.permissions.includes("manage_games")) {
      links.push({
        href: "/sub-agent/game-links",
        label: "Game Links",
      });
    }
  }

  if (agent.permissions.includes("manage_offers")) {
    links.push({
      href: "/sub-agent/offers",
      label: "Offers",
    });
  }

  if (agent.permissions.includes("manage_payment_methods")) {
    links.push({
      href: "/sub-agent/payment-methods",
      label: "Payment Methods",
    });
  }

  return links;
}

export default function Header({
  initialProfile,
}: {
  initialProfile: Profile | null;
}) {
  const [profile, setProfile] =
    useState<Profile | null>(initialProfile);

  const [subAgent, setSubAgent] =
    useState<SubAgent | null>(null);

  const [loading, setLoading] = useState(false);
  const [authChecked, setAuthChecked] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);

  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();

  const {
    unreadCount,
    authChecked: notificationAuthChecked,
  } = useNotifications();

  useEffect(() => {
    let active = true;

    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!active) return;

      if (!user) {
        setProfile(null);
        setSubAgent(null);
        setLoading(false);
        setAuthChecked(true);
        return;
      }

      const { data: profileData } =
        await supabase
          .from("profiles")
          .select("*")
          .eq("user_id", user.id)
          .single();

      if (!active) return;

      if (profileData) {
        setProfile(profileData as Profile);
        setSubAgent(null);
        setLoading(false);
        setAuthChecked(true);
        return;
      }

      const { data: agentData } =
        await supabase
          .from("sub_agents")
          .select("*")
          .eq("auth_user_id", user.id)
          .single();

      if (!active) return;

      if (
        agentData &&
        !(agentData as SubAgent).enabled
      ) {
        await supabase.auth.signOut();

        setProfile(null);
        setSubAgent(null);
        setLoading(false);
        setAuthChecked(true);

        return;
      }

      setProfile(null);
      setSubAgent(
        (agentData as SubAgent) ?? null
      );
      setLoading(false);
      setAuthChecked(true);
    }

    load();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      load();
      router.refresh();
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  async function handleLogout() {
    await supabase.auth.signOut();

    router.push(
      subAgent ? "/sub-agent/login" : "/"
    );

    router.refresh();
  }

  const isLoggedIn =
    !!profile || !!subAgent;

  const links =
    profile?.role === "admin"
      ? ADMIN_LINKS
      : subAgent
        ? subAgentLinks(subAgent)
        : CUSTOMER_LINKS;

  const displayName =
    profile?.username ??
    subAgent?.name ??
    "";

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-white/10 bg-base-950/70 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Link
            href="/"
            className="brand-title flex shrink-0 items-center gap-1.5 whitespace-nowrap text-base text-white sm:text-lg"
          >
            <img
              src="/logo.png"
              alt="Blue Whale Casino"
              className="h-7 w-7 shrink-0 rounded-full object-cover ring-1 ring-accent-500/40 sm:h-8 sm:w-8"
            />

            <span className="text-ocean-300">
              Blue Whale
            </span>

            <span className="text-accent-400">
              Casino
            </span>
          </Link>

          <div className="flex items-center gap-3">
            {isLoggedIn && <NotificationBell />}

            {authChecked &&
              !isLoggedIn && (
                <div className="hidden shrink-0 items-center gap-1.5 sm:flex">
                  <Link
                    href="/login"
                    className="btn-secondary whitespace-nowrap px-3 py-1.5 text-xs sm:text-sm"
                  >
                    Log in
                  </Link>

                  <Link
                    href="/signup"
                    className="btn-primary whitespace-nowrap px-3 py-1.5 text-xs sm:text-sm"
                  >
                    Sign up
                  </Link>
                </div>
              )}

            <button
              onClick={() =>
                setMenuOpen(true)
              }
              aria-label="Open menu"
              className="rounded-lg p-2 text-gray-200 hover:bg-base-800"
            >
              <span className="text-xl leading-none">
                ☰
              </span>
            </button>
          </div>
        </div>
      </header>

      {menuOpen && (
        <div className="fixed inset-0 z-50">
          <div
            className="absolute inset-0 bg-black/60 animate-fade-in"
            onClick={() =>
              setMenuOpen(false)
            }
          />

          <nav className="absolute right-0 top-0 flex h-full w-72 max-w-[85vw] animate-slide-in flex-col border-l border-white/10 bg-base-900/95 p-5 backdrop-blur-2xl">
            <div className="mb-6 flex items-center justify-between">
              <span className="font-semibold text-white">
                Menu
              </span>

              <button
                onClick={() =>
                  setMenuOpen(false)
                }
                aria-label="Close menu"
                className="rounded-lg p-1.5 text-gray-400 hover:bg-base-700 hover:text-gray-200"
              >
                ✕
              </button>
            </div>

            {!loading &&
              isLoggedIn && (
                <p className="mb-4 truncate text-sm text-gray-400">
                  Signed in as{" "}
                  <span className="text-gray-200">
                    {displayName}
                  </span>

                  {subAgent && (
                    <span className="ml-1 text-ocean-400">
                      (Sub-Agent)
                    </span>
                  )}
                </p>
              )}

            <div className="flex flex-1 flex-col gap-1 overflow-y-auto">
              {isLoggedIn ? (
                links.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="flex items-center justify-between rounded-lg px-3 py-2.5 text-gray-200 hover:bg-base-800"
                  >
                    {link.label}

                    {(link.label === "Notifications" ||
                      link.label === "🔔 Notifications") &&
                      unreadCount !== null &&
                      unreadCount > 0 && (
                        <span className="rounded-full bg-accent-500 px-2 py-0.5 text-xs font-bold text-base-950">
                          {unreadCount}
                        </span>
                      )}
                  </Link>
                ))
              ) : (
                <>
                  <Link
                    href="/"
                    className="rounded-lg px-3 py-2.5 text-gray-200 hover:bg-base-800"
                  >
                    🏠 Home
                  </Link>

                  <Link
                    href="/game-links"
                    className="rounded-lg px-3 py-2.5 text-gray-200 hover:bg-base-800"
                  >
                    🎮 Game Links
                  </Link>

                  <Link
                    href="/request-rules"
                    className="rounded-lg px-3 py-2.5 text-gray-200 hover:bg-base-800"
                  >
                    💲 Cashout Rules
                  </Link>

                  <Link
                    href="/login"
                    className="rounded-lg px-3 py-2.5 text-gray-200 hover:bg-base-800"
                  >
                    🔑 Log in
                  </Link>

                  <Link
                    href="/signup"
                    className="rounded-lg px-3 py-2.5 text-gray-200 hover:bg-base-800"
                  >
                    ✨ Sign up
                  </Link>
                </>
              )}
            </div>

            {isLoggedIn && (
              <button
                onClick={handleLogout}
                className="btn-secondary mt-4 w-full"
              >
                🚪 Logout
              </button>
            )}
          </nav>
        </div>
      )}
    </>
  );
}