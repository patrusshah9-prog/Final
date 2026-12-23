"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { LoadingSpinner, ErrorState } from "@/components/Feedback";

type Product = { id: string; name: string };

type Referral = {
  id: string;
  referred_username: string;
  referred_user_id: string | null;
  platform_id: string | null;
  status: "pending" | "approved" | "completed" | "rejected";
  created_at: string;
};

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
  approved: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  completed: "bg-green-500/10 text-green-400 border-green-500/20",
  rejected: "bg-red-500/10 text-red-400 border-red-500/20",
};

export default function ReferralSection() {
  const supabase = createClient();

  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<{ id: string } | null>(null);
  const [referralCode, setReferralCode] = useState("");
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [platforms, setPlatforms] = useState<Product[]>([]);
  const [copied, setCopied] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();

      setUser(authUser);

      if (!authUser) {
        setReady(true);
        return;
      }

      const [profileRes, referralsRes, productsRes] = await Promise.all([
        supabase
          .from("profiles")
          .select("referral_code")
          .eq("user_id", authUser.id)
          .single(),
        supabase
          .from("referrals")
          .select("*")
          .eq("referrer_user_id", authUser.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("products")
          .select("id, name")
          .eq("enabled", true)
          .order("display_order", { ascending: true }),
      ]);

      if (profileRes.error) setLoadError(profileRes.error.message);
      if (referralsRes.error) setLoadError(referralsRes.error.message);

      setReferralCode((profileRes.data as any)?.referral_code ?? "");
      setReferrals((referralsRes.data as Referral[]) ?? []);
      setPlatforms((productsRes.data as Product[]) ?? []);
      setReady(true);
    }

    load();
  }, []);

  const siteUrl =
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_SITE_URL ?? "https://bluewhaleslots.com";

  const referralLink = referralCode
    ? `${siteUrl}/signup?ref=${referralCode}`
    : "";

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(referralLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for browsers without clipboard access.
      window.prompt("Copy your referral link:", referralLink);
    }
  }

  async function selectGame(referral: Referral, platformId: string) {
    setSavingId(referral.id);
    setLoadError(null);

    const { error } = await supabase
      .from("referrals")
      .update({ platform_id: platformId || null })
      .eq("id", referral.id);

    if (error) {
      setLoadError(error.message);
    } else {
      setReferrals((prev) =>
        prev.map((r) =>
          r.id === referral.id ? { ...r, platform_id: platformId || null } : r
        )
      );
    }

    setSavingId(null);
  }

  function platformName(id: string | null) {
    return platforms.find((p) => p.id === id)?.name ?? "No game selected";
  }

  if (!ready) {
    return <LoadingSpinner label="Loading referrals…" />;
  }

  // Not logged in: invite them to log in to get their link.
  if (!user) {
    return (
      <section className="text-center">
        <div>
          <button
            type="button"
            className="rounded-2xl bg-accent-500 px-10 py-4 font-black text-base-950 shadow-[0_0_25px_rgba(234,179,8,0.25)] transition hover:bg-accent-400 sm:px-14 sm:py-5"
          >
            <span className="block text-sm font-semibold">Click to</span>
            <span className="block text-xl sm:text-2xl">
              Refer a Friend
            </span>
          </button>

          <p className="mt-3 text-sm text-gray-400">
            Log in to get your personal referral link and track your bonuses.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-2xl space-y-5 text-center">
      <div>
        <h2 className="text-2xl font-black text-white sm:text-3xl">
          Refer a Friend
        </h2>
        <p className="mt-2 text-base font-medium text-gray-300">
          Share your link. When your friend signs up, your referral bonus is
          added after their first deposit.
        </p>
      </div>

      {loadError && <ErrorState message={loadError} />}

      {/* Your referral link */}
      <div className="card space-y-3 p-5 text-left">
        <p className="text-sm font-semibold text-gray-200">
          Your referral link
        </p>

        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            readOnly
            value={referralLink || "Generating…"}
            className="input-field flex-1 text-sm"
            onFocus={(e) => e.target.select()}
          />

          <button
            type="button"
            onClick={copyLink}
            disabled={!referralLink}
            className="btn-primary whitespace-nowrap"
          >
            {copied ? "Copied!" : "Copy Link"}
          </button>
        </div>

        <p className="text-xs text-gray-500">
          Send this link to a friend. When they sign up through it, you&apos;ll
          be notified and the referral is tracked below.
        </p>
      </div>

      {/* Your referrals */}
      <div className="card space-y-4 p-5 text-left">
        <p className="text-sm font-semibold text-gray-200">
          Your referrals ({referrals.length})
        </p>

        {referrals.length === 0 ? (
          <p className="text-sm text-gray-400">
            No referrals yet. Share your link above to get started.
          </p>
        ) : (
          <ul className="space-y-3">
            {referrals.map((r) => (
              <li
                key={r.id}
                className="rounded-xl border border-white/10 bg-white/[0.03] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-gray-100">
                    {r.referred_username}
                  </span>

                  <span
                    className={
                      "rounded-full border px-2.5 py-0.5 text-xs font-medium " +
                      (STATUS_STYLES[r.status] ??
                        "border-gray-500/20 text-gray-400")
                    }
                  >
                    {r.status}
                  </span>
                </div>

                {r.status === "pending" && (
                  <p className="mt-2 text-sm text-yellow-300/90">
                    Referral bonus will be added after the first deposit of
                    your referred person.
                  </p>
                )}

                {r.status === "approved" && (
                  <p className="mt-2 text-sm text-blue-300/90">
                    Your referred player made their first deposit. Bonus is
                    ready on the game you selected.
                  </p>
                )}

                <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <label className="text-xs font-medium text-gray-400">
                    Load bonus on:
                  </label>

                  <select
                    className="input-field flex-1 text-sm"
                    value={r.platform_id ?? ""}
                    onChange={(e) =>
                      selectGame(r, e.target.value)
                    }
                    disabled={savingId === r.id}
                  >
                    <option value="">
                      Select a game
                    </option>

                    {platforms.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                {r.platform_id && (
                  <p className="mt-2 text-xs text-gray-500">
                    Selected game:{" "}
                    <span className="text-gray-300">
                      {platformName(r.platform_id)}
                    </span>
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="text-xs text-gray-500">
        Questions?{" "}
        <Link href="/messages" className="text-accent-400 hover:underline">
          Message us
        </Link>{" "}
        from your account.
      </p>
    </section>
  );
}
