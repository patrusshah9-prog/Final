"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import AdminTable from "@/components/AdminTable";
import { LoadingSpinner, ErrorState } from "@/components/Feedback";

type ReferralRow = {
  id: string;
  referrer_user_id: string;
  referred_username: string;
  platform_id: string | null;
  status: string;
  created_at: string;
  referrer_name: string;
  referrer_email: string | null;
  platform_name: string;
};

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
  approved: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  completed: "bg-green-500/10 text-green-400 border-green-500/20",
  rejected: "bg-red-500/10 text-red-400 border-red-500/20",
};

export default function ReferralsManager() {
  const supabase = createClient();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<ReferralRow[]>([]);
  const [search, setSearch] = useState("");

  async function load() {
    setError(null);

    const { data, error: referralsError } = await supabase
      .from("referrals")
      .select("*")
      .order("created_at", { ascending: false });

    if (referralsError) {
      setError(referralsError.message);
      setLoading(false);
      return;
    }

    const rawRows = (data as Omit<
      ReferralRow,
      "referrer_name" | "referrer_email" | "platform_name"
    >[]) ?? [];

    const referrerIds = [
      ...new Set(rawRows.map((r) => r.referrer_user_id)),
    ];

    const platformIds = [
      ...new Set(
        rawRows
          .map((r) => r.platform_id)
          .filter((id): id is string => id != null)
      ),
    ];

    const [profilesRes, platformsRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("user_id, username, email")
        .in("user_id", referrerIds),
      supabase.from("products").select("id, name").in("id", platformIds),
    ]);

    const merged: ReferralRow[] = rawRows.map((r) => ({
      ...r,
      referrer_name:
        (profilesRes.data ?? []).find(
          (p: any) => p.user_id === r.referrer_user_id
        )?.username ?? "Unknown",
      referrer_email:
        (profilesRes.data ?? []).find(
          (p: any) => p.user_id === r.referrer_user_id
        )?.email ?? null,
      platform_name:
        (platformsRes.data ?? []).find(
          (p: any) => p.id === r.platform_id
        )?.name ?? "Unknown Platform",
    }));

    setRows(merged);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();

    if (!q) return rows;

    return rows.filter(
      (r) =>
        r.referrer_name.toLowerCase().includes(q) ||
        (r.referrer_email ?? "").toLowerCase().includes(q) ||
        r.referred_username.toLowerCase().includes(q) ||
        r.platform_name.toLowerCase().includes(q)
    );
  }, [rows, search]);

  if (loading) {
    return <LoadingSpinner label="Loading referrals…" />;
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-white">Referrals</h1>
        <p className="mt-1 text-sm text-gray-400">
          Who referred whom, with the platform they want to play on.
        </p>
      </div>

      <input
        className="input-field max-w-md"
        placeholder="Search referrer, email, referred, platform..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      {error && <ErrorState message={error} />}

      <AdminTable
        rows={filtered}
        emptyMessage="No referrals yet."
        columns={[
          {
            header: "Referrer",
            render: (row) => (
              <div>
                <div className="font-medium">
                  {row.referrer_name}
                </div>

                {row.referrer_email && (
                  <div className="text-xs text-green-400">
                    {row.referrer_email}
                  </div>
                )}
              </div>
            ),
          },
          {
            header: "Referred Player",
            render: (row) => row.referred_username,
          },
          {
            header: "Platform",
            render: (row) => row.platform_name,
          },
          {
            header: "Status",
            render: (row) => (
              <span
                className={
                  "rounded-full border px-2.5 py-0.5 text-xs font-medium " +
                  (STATUS_STYLES[row.status] ??
                    "border-gray-500/20 text-gray-400")
                }
              >
                {row.status}
              </span>
            ),
          },
          {
            header: "Date",
            render: (row) =>
              new Date(row.created_at).toLocaleString(),
          },
        ]}
      />
    </div>
  );
}
