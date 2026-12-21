"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import {
  LoadingSpinner,
  EmptyState,
  ErrorState,
} from "@/components/Feedback";
import ImageUpload from "@/components/ImageUpload";
import type {
  RequestMethod,
  RequestRule,
  Profile,
  Product,
} from "@/types/database";

function generateReference() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";

  for (let i = 0; i < 8; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }

  return `REQ-${code}`;
}

export default function RequestPage() {
  const supabase = createClient();

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [methods, setMethods] = useState<RequestMethod[]>([]);
  const [rules, setRules] = useState<RequestRule[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [amount, setAmount] = useState("");
  const [tip, setTip] = useState("");
  const [methodId, setMethodId] = useState("");
  const [accountDetails, setAccountDetails] = useState("");
  const [gameName, setGameName] = useState("");
  const [gameUsername, setGameUsername] = useState("");
  const [paymentQrImageUrl, setPaymentQrImageUrl] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [successRef, setSuccessRef] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data: p, error: profileError } = await supabase
          .from("profiles")
          .select("user_id, username")
          .eq("user_id", user.id)
          .single();

        if (profileError) {
          setLoadError(profileError.message);
        }

        setProfile((p as Profile) ?? null);
      }

      const [methodsRes, rulesRes, productsRes] = await Promise.all([
        supabase
          .from("request_methods")
          .select("id, name, instructions, enabled, display_order")
          .eq("enabled", true)
          .order("display_order"),

        supabase
          .from("request_rules")
          .select("id, title, content, minimum_amount, maximum_amount, instructions, enabled, image_url")
          .eq("enabled", true),

        supabase
          .from("products")
          .select("id, name")
          .eq("enabled", true)
          .order("display_order"),
      ]);

      const loadErrors = [
        methodsRes.error?.message,
        rulesRes.error?.message,
        productsRes.error?.message,
      ].filter(Boolean);

      if (loadErrors.length > 0) {
        setLoadError(loadErrors.join(" "));
      }

      setMethods((methodsRes.data as RequestMethod[]) ?? []);
      setRules((rulesRes.data as RequestRule[]) ?? []);
      setProducts((productsRes.data as Product[]) ?? []);

      setLoading(false);
    }

    load();

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user || !profile) {
      setFormError("Please log in to submit a request.");
      return;
    }

    const amt = parseFloat(amount);

    if (!amt || amt <= 0) {
      setFormError("Please enter a valid amount.");
      return;
    }

    if (!methodId) {
      setFormError("Please select a request method.");
      return;
    }

    if (!accountDetails.trim()) {
      setFormError("Please enter your account / tag / details.");
      return;
    }

    if (!gameName.trim()) {
      setFormError("Please select your game / platform.");
      return;
    }

    if (!gameUsername.trim()) {
      setFormError("Please enter your in-game username.");
      return;
    }

    const applicableRule = rules.find(
      (r) =>
        (r.minimum_amount == null || amt >= r.minimum_amount) &&
        (r.maximum_amount == null || amt <= r.maximum_amount)
    );

    if (rules.length > 0 && !applicableRule) {
      setFormError(
        "The amount entered is outside the allowed request range."
      );
      return;
    }

    const tipAmount =
      tip.trim() === "" ? 0 : parseFloat(tip);

    if (!Number.isFinite(tipAmount) || tipAmount < 0) {
      setFormError("Please enter a valid tip amount.");
      return;
    }

    setSubmitting(true);

    const requestMessage =
      `Game Name: ${gameName.trim()}\n` +
      `In-Game Username: ${gameUsername.trim()}`;

    let reference = generateReference();
    let created: { id: string } | null = null;
    let attempts = 0;

    while (!created && attempts < 5) {
      attempts++;

      const { data, error } = await supabase
        .from("requests")
        .insert({
          reference_number: reference,
          user_id: user.id,
          username: profile.username,
          amount: amt,
          tip: tipAmount,
          request_method_id: methodId,
          account_details: accountDetails.trim(),
          message: requestMessage,
          payment_qr_image_url: paymentQrImageUrl || null,
          status: "pending",
        })
        .select("id")
        .single();

      if (data) {
        created = data;
      } else if (error?.code === "23505") {
        reference = generateReference();
      } else {
        setSubmitting(false);

        setFormError(
          error?.message ??
            "Something went wrong. Please try again."
        );

        return;
      }
    }

    setSubmitting(false);

    if (created) {
      setSuccessRef(reference);
    }
  }

  if (loading) {
    return <LoadingSpinner label="Loading request form…" />;
  }

  if (successRef) {
    return (
      <div className="mx-auto max-w-md py-10 text-center">
        <div className="card animate-fade-in p-8">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-green-500/15 text-3xl text-green-400">
            ✓
          </div>

          <h1 className="text-xl font-semibold text-gray-100">
            Request submitted!
          </h1>

          <p className="mt-2 text-sm text-gray-400">
            Reference:
          </p>

          <p className="mt-1 font-mono text-lg text-accent-400">
            {successRef}
          </p>

          <p className="mt-3 text-sm text-gray-400">
            Your cashout request is now being processed. <br />
            Please wait for an update.
          </p>

          <div className="mt-6 flex justify-center gap-3">
            <Link href="/" className="btn-secondary">
              Return Home
            </Link>

            <Link href="/history" className="btn-primary">
              View History
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl space-y-6 pb-10">
      <h1 className="text-2xl font-bold text-white">
        Request Cashout
      </h1>

      {loadError && <ErrorState message={loadError} />}

      {rules.length > 0 && (
        <div className="card space-y-3 p-5">
          {rules.map((r) => (
            <div
              key={r.id}
              className="text-sm text-gray-400"
            >
              <p className="font-medium text-gray-200">
                {r.title}
              </p>

              {r.content && (
                <p className="mt-0.5">{r.content}</p>
              )}

              {(r.minimum_amount != null ||
                r.maximum_amount != null) && (
                <p className="mt-0.5">
                  Allowed amount (in USD):{" "}
                  {r.minimum_amount ?? "—"} to{" "}
                  {r.maximum_amount ?? "—"}
                </p>
              )}

              {r.instructions && (
                <p className="mt-0.5">
                  {r.instructions}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {methods.length === 0 ? (
        <EmptyState title="No request methods available right now" />
      ) : (
        <form
          onSubmit={handleSubmit}
          className="card space-y-4 p-5"
        >
          {/* Amount */}
          <div>
            <label
              className="label-text"
              htmlFor="amount"
            >
             Cashout Amount
            </label>

            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                $
              </span>

              <input
                id="amount"
                type="number"
                min="0"
                step="0.01"
                required
                className="input-field pl-7"
                value={amount}
                onChange={(e) =>
                  setAmount(e.target.value)
                }
              />
            </div>
          </div>

          {/* Tip */}
          <div>
            <label
              className="label-text"
              htmlFor="tip"
            >
              Tip{" "}
              <span className="text-gray-500">
                (Optional)
              </span>
            </label>

            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                $
              </span>

              <input
                id="tip"
                type="number"
                min="0"
                step="0.01"
                className="input-field pl-7"
                placeholder="0"
                value={tip}
                onChange={(e) =>
                  setTip(e.target.value)
                }
              />
            </div>
          </div>

          {/* Request method */}
          <div>
            <label
              className="label-text"
              htmlFor="method"
            >
              Choose Wallet
            </label>

            <select
              id="method"
              required
              className="input-field"
              value={methodId}
              onChange={(e) =>
                setMethodId(e.target.value)
              }
            >
              <option value="">
                Select a method
              </option>

              {methods.map((m) => (
                <option
                  key={m.id}
                  value={m.id}
                >
                  {m.name}
                </option>
              ))}
            </select>

            {methods.find(
              (m) => m.id === methodId
            )?.instructions && (
              <p className="mt-1.5 text-xs text-gray-500">
                {
                  methods.find(
                    (m) => m.id === methodId
                  )?.instructions
                }
              </p>
            )}
          </div>

          {/* Account / tag / details */}
          <div>
            <label
              className="label-text"
              htmlFor="accountDetails"
            >
              Account / TAG / details
            </label>

            <input
              id="accountDetails"
              required
              className="input-field"
              placeholder="Enter your payment account / tag"
              value={accountDetails}
              onChange={(e) =>
                setAccountDetails(e.target.value)
              }
            />
          </div>

          {/* Game / Platform */}
          <div>
            <label
              className="label-text"
              htmlFor="gameName"
            >
              🎮 Game / Platform
            </label>

            <select
              id="gameName"
              required
              className="input-field"
              value={gameName}
              onChange={(e) =>
                setGameName(e.target.value)
              }
            >
              <option value="">
                Select a game / platform
              </option>

              {products.map((product) => (
                <option
                  key={product.id}
                  value={product.name}
                >
                  {product.name}
                </option>
              ))}
            </select>
          </div>

          {/* In-game username */}
          <div>
            <label
              className="label-text"
              htmlFor="gameUsername"
            >
              👤 Game Username
            </label>

            <input
              id="gameUsername"
              required
              className="input-field"
              placeholder="Enter your in-game username"
              value={gameUsername}
              onChange={(e) =>
                setGameUsername(e.target.value)
              }
            />
          </div>

          {/* Payment QR */}
          <ImageUpload
            bucket="request-payment-qr"
            currentUrl={paymentQrImageUrl}
            onUploaded={(url) =>
              setPaymentQrImageUrl(url)
            }
            label="Attach your payment QR"
          />

          {formError && (
            <ErrorState message={formError} />
          )}

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary w-full"
          >
            {submitting
              ? "Submitting…"
              : "Submit request"}
          </button>
        </form>
      )}
    </div>
  );
}