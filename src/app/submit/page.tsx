"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  PaymentMethodCard,
  PaymentDetails,
} from "@/components/PaymentMethodCard";
import ImageUpload from "@/components/ImageUpload";
import { LoadingSpinner, EmptyState, ErrorState } from "@/components/Feedback";
import type { Product, PaymentMethod, Profile } from "@/types/database";

function generateReference() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return `SUB-${code}`;
}

export default function SubmitPage() {
  return (
    <Suspense fallback={<LoadingSpinner label="Loading submission form…" />}>
      <SubmitPageInner />
    </Suspense>
  );
}

function SubmitPageInner() {
  const supabase = createClient();
  const searchParams = useSearchParams();

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);

  const [selectedProductIds, setSelectedProductIds] = useState<Set<string>>(
    new Set()
  );
  const [selectedMethodId, setSelectedMethodId] = useState<string | null>(null);
  const [amountPaid, setAmountPaid] = useState("");
  const [transactionRef, setTransactionRef] = useState("");
  const [note, setNote] = useState("");
  const [gameAmounts, setGameAmounts] = useState<Record<string, string>>({});
  const [screenshotPath, setScreenshotPath] = useState<string | null>(null);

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

      const [productsRes, methodsRes] = await Promise.all([
        supabase
          .from("products")
          .select("id, name")
          .eq("enabled", true)
          .order("display_order"),
        supabase
          .from("payment_methods")
          .select(
            "id, name, qr_image_url, payment_url, account_reference, instructions"
          )
          .eq("enabled", true)
          .order("display_order"),
      ]);

      const loadErrors = [
        productsRes.error?.message,
        methodsRes.error?.message,
      ].filter(Boolean);

      if (loadErrors.length > 0) {
        setLoadError(loadErrors.join(" "));
      }

      const loadedProducts = (productsRes.data as Product[]) ?? [];

      setProducts(loadedProducts);
      setMethods((methodsRes.data as PaymentMethod[]) ?? []);

      const productIdFromUrl = searchParams.get("product");

      if (
        productIdFromUrl &&
        loadedProducts.some((p) => p.id === productIdFromUrl)
      ) {
        setSelectedProductIds(new Set([productIdFromUrl]));
      }

      setLoading(false);
    }

    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggleProduct(id: string) {
    setSelectedProductIds((prev) => {
      const next = new Set(prev);

      if (next.has(id)) {
        next.delete(id);
        setGameAmounts((current) => {
          const updated = { ...current };
          delete updated[id];
          return updated;
        });
      } else {
        next.add(id);
      }

      return next;
    });
  }

  function updateGameAmount(id: string, value: string) {
    setGameAmounts((prev) => ({
      ...prev,
      [id]: value,
    }));
  }

  const selectedMethod =
    methods.find((m) => m.id === selectedMethodId) ?? null;

  const selectedProducts = products.filter((p) =>
    selectedProductIds.has(p.id)
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user || !profile) {
      setFormError("Please log in to submit.");
      return;
    }

    if (selectedProducts.length === 0) {
      setFormError("Please select at least one game.");
      return;
    }

    if (!selectedMethodId) {
      setFormError("Please select a payment method.");
      return;
    }

    const amount = parseFloat(amountPaid);

    if (!amount || amount <= 0) {
      setFormError("Please enter a valid amount.");
      return;
    }

    if (!screenshotPath) {
      setFormError("Please upload your payment screenshot.");
      return;
    }

    if (selectedProducts.length > 1) {
      const missingGameAmount = selectedProducts.some((product) => {
        const value = gameAmounts[product.id]?.trim();
        const parsed = value ? parseFloat(value) : NaN;
        return !value || !Number.isFinite(parsed) || parsed <= 0;
      });

      if (missingGameAmount) {
        setFormError("Please enter the amount for each selected game.");
        return;
      }
    }

    let submissionNote = note.trim();

    if (selectedProducts.length > 1) {
      const gameAmountDetails = selectedProducts
        .map((product) => `${product.name}=${gameAmounts[product.id].trim()}`)
        .join(", ");

      submissionNote = submissionNote
        ? `${gameAmountDetails}\n${submissionNote}`
        : gameAmountDetails;
    }

    setSubmitting(true);

    let reference = generateReference();
    let submission: { id: string } | null = null;
    let attempts = 0;

    while (!submission && attempts < 5) {
      attempts++;

      const { data, error } = await supabase
        .from("submissions")
        .insert({
          reference_number: reference,
          user_id: user.id,
          username: profile.username,
          amount_paid: amount,
          payment_method_id: selectedMethodId,
          transaction_reference: transactionRef.trim(),
          screenshot_url: screenshotPath,
          note: submissionNote || null,
          status: "pending",
        })
        .select("id")
        .single();

      if (data) {
        submission = data;
      } else if (error?.code === "23505") {
        reference = generateReference();
      } else {
        setSubmitting(false);
        setFormError(
          error?.message ?? "Something went wrong. Please try again."
        );
        return;
      }
    }

    if (!submission) {
      setSubmitting(false);
      setFormError(
        "Could not generate a unique reference. Please try again."
      );
      return;
    }

    const items = selectedProducts.map((p) => ({
      submission_id: submission!.id,
      product_id: p.id,
      product_name_snapshot: p.name,
    }));

    const { error: itemsError } = await supabase
      .from("submission_items")
      .insert(items);

    setSubmitting(false);

    if (itemsError) {
      setFormError(
        `Submission saved, but recording games failed: ${itemsError.message}. Please contact support.`
      );
      return;
    }

    setSuccessRef(reference);
  }

  if (loading) {
    return <LoadingSpinner label="Loading submission form…" />;
  }

  if (successRef) {
    return (
      <div className="mx-auto max-w-md py-10 text-center">
        <div className="card animate-fade-in p-8">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-green-500/15 text-3xl text-green-400">
            ✓
          </div>

          <h1 className="text-xl font-semibold text-gray-100">
            Submission successful!
          </h1>

          <p className="mt-2 text-sm text-gray-400">Reference:</p>

          <p className="mt-1 font-mono text-lg text-accent-400">
            {successRef}
          </p>

          <p className="mt-3 text-sm text-gray-400">
            Your submission has been received and is pending review.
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
    <div className="mx-auto max-w-2xl space-y-8 pb-10">
      <h1 className="text-2xl font-bold text-white">Submit</h1>

      {loadError && <ErrorState message={loadError} />}

      {/* Multiple game instruction */}
      <div className="rounded-xl border border-accent-500/20 bg-accent-500/5 px-4 py-3">
        <p className="text-sm text-gray-300">
          🤖 Your Game ID & Password will be provided through notifications 🔔
        </p>
        <p className="text-sm text-gray-300">
          🤖 Feel free to choose one or more games you’d like to play
        </p>
      </div>

      {/* Step 1: Games */}
      <section>
        <h2 className="mb-3 text-lg font-semibold text-gray-200">
          1. Select games
        </h2>

        {products.length === 0 ? (
          <EmptyState title="No games available right now" />
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {products.map((p) => {
              const selected = selectedProductIds.has(p.id);

              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => toggleProduct(p.id)}
                  className={`rounded-xl border px-4 py-3 text-left text-sm font-medium transition ${
                    selected
                      ? "border-accent-500 bg-accent-500/15 text-white"
                      : "border-base-700 bg-base-800 text-gray-300 hover:border-base-600 hover:text-white"
                  }`}
                >
                  {p.name}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Step 2: Payment method */}
      <section>
        <h2 className="mb-3 text-lg font-semibold text-gray-200">
          2. Select payment method
        </h2>

        {methods.length === 0 ? (
          <EmptyState title="No payment methods available right now" />
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {methods.map((m) => (
              <PaymentMethodCard
                key={m.id}
                method={m}
                selected={selectedMethodId === m.id}
                onSelect={() => setSelectedMethodId(m.id)}
              />
            ))}
          </div>
        )}

        {selectedMethod && (
          <div className="mt-4">
            <PaymentDetails method={selectedMethod} />
          </div>
        )}
      </section>

      {/* Step 3: Payment details */}
      <section>
        <h2 className="mb-3 text-lg font-semibold text-gray-200">
          3. Payment details
        </h2>

        <form onSubmit={handleSubmit} className="card space-y-4 p-5">
          <div>
            <label className="label-text">Username</label>

            <input
              className="input-field"
              value={profile?.username ?? ""}
              disabled
            />
          </div>

          <div>
            <label className="label-text">Selected games</label>

            {selectedProducts.length === 0 ? (
              <p className="text-sm text-gray-500">
                No games selected yet.
              </p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {selectedProducts.map((p) => (
                  <li
                    key={p.id}
                    className="rounded-full bg-base-700 px-3 py-1 text-xs text-gray-200"
                  >
                    {p.name}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <label className="label-text" htmlFor="amount">
              How much did you pay?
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
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="label-text">Payment Method</label>

            <input
              className="input-field"
              value={selectedMethod?.name ?? "None selected"}
              disabled
            />
          </div>

          <div>
            <label className="label-text" htmlFor="txnRef">
              Transaction / Reference ID (Optional)
            </label>

            <input
              id="txnRef"
              className="input-field"
              value={transactionRef}
              onChange={(e) => setTransactionRef(e.target.value)}
            />
          </div>

          {/* Game amounts */}
          {selectedProducts.length > 1 && (
            <div className="rounded-xl border border-base-700 bg-base-800/60 p-4">
              <p className="mb-1 text-sm font-semibold text-gray-200">
                How much would you like to load in each game?
              </p>

              <p className="mb-4 text-xs text-gray-500">
                Enter the amount you would like loaded into each selected game.
              </p>

              <div className="space-y-3">
                {selectedProducts.map((p) => (
                  <div key={p.id}>
                    <label
                      className="mb-1 block text-sm text-gray-300"
                      htmlFor={`game-amount-${p.id}`}
                    >
                      {p.name}
                    </label>

                    <div className="relative">
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                        $
                      </span>

                      <input
                        id={`game-amount-${p.id}`}
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        placeholder="Enter amount"
                        className="input-field pl-7"
                        value={gameAmounts[p.id] ?? ""}
                        onChange={(e) =>
                          updateGameAmount(p.id, e.target.value)
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <ImageUpload
            bucket="submission-screenshots"
            pathPrefix={profile?.user_id}
            label="Payment screenshot (Required)"
            onUploaded={(_url, path) => {
              setScreenshotPath(path);
            }}
          />

          <div>
            <label className="label-text" htmlFor="note">
              Additional Note (Optional)
            </label>

            <textarea
              id="note"
              rows={3}
              className="input-field"
              placeholder="Anything else you'd like us to know?"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          {formError && <ErrorState message={formError} />}

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary w-full"
          >
            {submitting ? "Submitting…" : "Submit"}
          </button>
        </form>
      </section>
    </div>
  );
}