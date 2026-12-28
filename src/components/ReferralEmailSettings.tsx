"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const OPTIONS = [
  {
    value: "credentials",
    label: "Include account & password",
    description:
      "The referrer's Gmail receives the new player's email address and password.",
  },
  {
    value: "loaded",
    label: "Account loaded notice only",
    description:
      "The referrer gets an email saying the account was loaded — no password is shared.",
  },
  {
    value: "off",
    label: "Off",
    description:
      "Don't email the referrer. The in-app referral notification still fires.",
  },
];

export default function ReferralEmailSettings() {
  const supabase = createClient();

  const [mode, setMode] = useState<string>("credentials");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function load() {
    const { data } = await supabase
      .from("site_settings")
      .select("value")
      .eq("key", "referral_email_mode")
      .maybeSingle();

    setMode(data?.value === "loaded" || data?.value === "off" ? data.value : "credentials");
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function save(value: string) {
    setSaving(true);
    setMessage("");
    setError("");

    const { error: saveError } = await supabase
      .from("site_settings")
      .upsert({ key: "referral_email_mode", value });

    if (saveError) {
      setError(saveError.message);
      setSaving(false);
      return;
    }

    setMode(value);
    setMessage("Setting saved.");
    setSaving(false);
  }

  if (loading) {
    return (
      <div className="card p-5">
        <p className="text-sm text-gray-400">Loading referral settings...</p>
      </div>
    );
  }

  return (
    <div className="card space-y-4 p-5">
      <div>
        <h2 className="text-lg font-bold text-white">Referral Email Notifications</h2>
        <p className="mt-1 text-sm text-gray-500">
          When a player signs up through a referral link, the referrer is emailed
          in their Gmail. Choose what that email should contain.
        </p>
      </div>

      <div className="space-y-2">
        {OPTIONS.map((option) => (
          <label
            key={option.value}
            className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
              mode === option.value
                ? "border-accent-500/60 bg-accent-500/10"
                : "border-base-700 bg-base-950/60 hover:border-base-600"
            }`}
          >
            <input
              type="radio"
              name="referral_email_mode"
              value={option.value}
              checked={mode === option.value}
              disabled={saving}
              onChange={() => save(option.value)}
              className="mt-1 accent-amber-400"
            />
            <span>
              <span className="block text-sm font-semibold text-gray-200">
                {option.label}
              </span>
              <span className="mt-0.5 block text-xs text-gray-500">
                {option.description}
              </span>
            </span>
          </label>
        ))}
      </div>

      {message && <p className="text-sm text-ocean-400">{message}</p>}
      {error && <p className="text-sm text-red-400">{error}</p>}
    </div>
  );
}
