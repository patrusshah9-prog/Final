"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import AdminTable from "@/components/AdminTable";
import Modal from "@/components/Modal";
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

type ProductOption = { id: string; name: string };

const STATUSES = ["pending", "approved", "completed", "rejected"];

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
  const [success, setSuccess] = useState<string | null>(null);
  const [rows, setRows] = useState<ReferralRow[]>([]);
  const [search, setSearch] = useState("");

  const [products, setProducts] = useState<ProductOption[]>([]);

  const [editing, setEditing] = useState<ReferralRow | null>(null);
  const [editUsername, setEditUsername] = useState("");
  const [editPlatform, setEditPlatform] = useState("");
  const [editStatus, setEditStatus] = useState("pending");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [emailing, setEmailing] = useState<ReferralRow | null>(null);
  const [emailIncludePassword, setEmailIncludePassword] = useState(true);
  const [emailPassword, setEmailPassword] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);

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

    const [profilesRes, platformsRes, productsRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("user_id, username, email")
        .in("user_id", referrerIds),
      supabase.from("products").select("id, name").in("id", platformIds),
      supabase
        .from("products")
        .select("id, name")
        .eq("enabled", true)
        .order("display_order", { ascending: true }),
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
    setProducts((productsRes.data as ProductOption[]) ?? []);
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

  function openEdit(row: ReferralRow) {
    setEditing(row);
    setEditUsername(row.referred_username);
    setEditPlatform(row.platform_id ?? "");
    setEditStatus(row.status);
    setError(null);
    setSuccess(null);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();

    if (!editing) return;

    setSaving(true);
    setError(null);

    const { error: updateError } = await supabase
      .from("referrals")
      .update({
        referred_username: editUsername.trim(),
        platform_id: editPlatform || null,
        status: editStatus,
      })
      .eq("id", editing.id);

    setSaving(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setEditing(null);
    setSuccess("Referral updated.");
    await load();
  }

  function openEmail(row: ReferralRow) {
    setEmailing(row);
    setEmailIncludePassword(true);
    setEmailPassword("");
    setError(null);
    setSuccess(null);
  }

  async function handleSendEmail(e: React.FormEvent) {
    e.preventDefault();

    if (!emailing) return;

    if (emailIncludePassword && !emailPassword.trim()) {
      setError("Enter the player's password, or choose the loaded-notice-only option.");
      return;
    }

    setSendingEmail(true);
    setError(null);

    try {
      const res = await fetch("/api/admin/referral-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          referral_id: emailing.id,
          include_password: emailIncludePassword,
          password: emailIncludePassword ? emailPassword.trim() : "",
        }),
      });

      const payload = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(payload.error || "Unable to send the email right now.");
        return;
      }

      setEmailing(null);
      setEmailPassword("");
      setSuccess(
        `Email sent to ${payload.sentTo ?? emailing.referrer_email ?? "the referrer"}.`
      );
    } catch {
      setError("Unable to send the email right now. Please try again.");
    } finally {
      setSendingEmail(false);
    }
  }

  async function handleDelete(row: ReferralRow) {
    if (
      !window.confirm(
        `Delete the referral from ${row.referrer_name} (${row.referrer_email ?? "no email"}) for "${row.referred_username}"?`
      )
    ) {
      return;
    }

    setDeletingId(row.id);
    setError(null);

    const { error: deleteError } = await supabase
      .from("referrals")
      .delete()
      .eq("id", row.id);

    setDeletingId(null);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    setSuccess("Referral deleted.");
    await load();
  }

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

      {success && (
        <div className="rounded-lg border border-green-500/20 bg-green-500/10 px-4 py-3 text-sm text-green-400">
          {success}
        </div>
      )}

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
          {
            header: "Actions",
            render: (row) => (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(row)}
                  className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-gray-200 transition hover:bg-white/5"
                >
                  Edit
                </button>

                <button
                  type="button"
                  onClick={() => openEmail(row)}
                  disabled={!row.referrer_email}
                  title={
                    row.referrer_email
                      ? "Send the referrer an email in their Gmail"
                      : "This referrer has no email on their profile"
                  }
                  className="rounded-lg border border-accent-500/40 px-3 py-1.5 text-xs text-accent-300 transition hover:bg-accent-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Email
                </button>

                <button
                  type="button"
                  onClick={() => handleDelete(row)}
                  disabled={deletingId === row.id}
                  className="rounded-lg border border-red-500/30 px-3 py-1.5 text-xs text-red-400 transition hover:bg-red-500/10 disabled:opacity-50"
                >
                  {deletingId === row.id
                    ? "Deleting…"
                    : "Delete"}
                </button>
              </div>
            ),
          },
        ]}
      />

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title="Edit referral"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {editing && (
            <p className="text-sm text-gray-400">
              Referrer:{" "}
              <span className="font-medium text-gray-200">
                {editing.referrer_name}
              </span>{" "}
              <span className="text-green-400">
                {editing.referrer_email ?? ""}
              </span>
            </p>
          )}

          <div>
            <label className="label-text">
              Referred player username
            </label>

            <input
              className="input-field"
              value={editUsername}
              onChange={(e) =>
                setEditUsername(e.target.value)
              }
              required
            />
          </div>

          <div>
            <label className="label-text">Platform</label>

            <select
              className="input-field"
              value={editPlatform}
              onChange={(e) =>
                setEditPlatform(e.target.value)
              }
            >
              <option value="">
                No platform selected
              </option>

              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label-text">Status</label>

            <select
              className="input-field"
              value={editStatus}
              onChange={(e) =>
                setEditStatus(e.target.value)
              }
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="btn-primary w-full"
          >
            {saving ? "Saving…" : "Save changes"}
          </button>
        </form>
      </Modal>

      <Modal
        open={emailing !== null}
        onClose={() => {
          if (!sendingEmail) setEmailing(null);
        }}
        title="Email the referrer"
      >
        {emailing && (
          <form onSubmit={handleSendEmail} className="space-y-4">
            <div className="space-y-1 rounded-xl border border-base-700 bg-base-950/60 p-3 text-sm">
              <p className="text-gray-400">
                To:{" "}
                <span className="font-medium text-green-400">
                  {emailing.referrer_email ?? "no email"}
                </span>{" "}
                <span className="text-gray-500">
                  ({emailing.referrer_name})
                </span>
              </p>
              <p className="text-gray-400">
                Player:{" "}
                <span className="font-medium text-gray-200">
                  {emailing.referred_username}
                </span>
              </p>
            </div>

            <div className="space-y-2">
              <label
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
                  emailIncludePassword
                    ? "border-accent-500/60 bg-accent-500/10"
                    : "border-base-700 bg-base-950/60 hover:border-base-600"
                }`}
              >
                <input
                  type="radio"
                  name="referral_email_kind"
                  checked={emailIncludePassword}
                  disabled={sendingEmail}
                  onChange={() => setEmailIncludePassword(true)}
                  className="mt-1 accent-amber-400"
                />
                <span>
                  <span className="block text-sm font-semibold text-gray-200">
                    Include account &amp; password
                  </span>
                  <span className="mt-0.5 block text-xs text-gray-500">
                    The email shows the player&apos;s account and the password
                    you type below.
                  </span>
                </span>
              </label>

              <label
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
                  !emailIncludePassword
                    ? "border-accent-500/60 bg-accent-500/10"
                    : "border-base-700 bg-base-950/60 hover:border-base-600"
                }`}
              >
                <input
                  type="radio"
                  name="referral_email_kind"
                  checked={!emailIncludePassword}
                  disabled={sendingEmail}
                  onChange={() => setEmailIncludePassword(false)}
                  className="mt-1 accent-amber-400"
                />
                <span>
                  <span className="block text-sm font-semibold text-gray-200">
                    Account loaded notice only
                  </span>
                  <span className="mt-0.5 block text-xs text-gray-500">
                    The email says the account was loaded — no password is
                    shared.
                  </span>
                </span>
              </label>
            </div>

            {emailIncludePassword && (
              <div>
                <label className="label-text">
                  Player&apos;s password{" "}
                  <span className="font-normal text-gray-500">
                    (not stored — used only for this email)
                  </span>
                </label>

                <input
                  className="input-field"
                  value={emailPassword}
                  onChange={(e) => setEmailPassword(e.target.value)}
                  placeholder="Type the password to include"
                  autoComplete="off"
                  required={emailIncludePassword}
                />
              </div>
            )}

            {error && (
              <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={sendingEmail}
              className="btn-primary w-full"
            >
              {sendingEmail ? "Sending…" : "Send email"}
            </button>
          </form>
        )}
      </Modal>
    </div>
  );
}
