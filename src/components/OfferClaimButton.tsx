"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import type { Product } from "@/types/database";

interface OfferClaimButtonProps {
  offerId: string;
  buttonLabel: string;
  variant?: "signup" | "default";
}

/*
 * Bookable offer button.
 *
 * Flow: player taps the button, picks the game they want to claim
 * the offer on, and books it (offer_claims row, status 'pending').
 * One booking per player per offer — enforced in the database by
 * the uniq_offer_claims_offer_user index (23505 → friendly message).
 * After a successful booking the home page re-renders and hides
 * the offer from this player (see OffersSection).
 */
export default function OfferClaimButton({
  offerId,
  buttonLabel,
  variant = "default",
}: OfferClaimButtonProps) {
  const supabase = createClient();
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bookedGame, setBookedGame] = useState<string | null>(null);

  async function openGameSelector() {
    setError(null);

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      router.push("/login?redirectTo=/");
      return;
    }

    setOpen(true);
    setLoadingProducts(true);

    const { data, error: productsError } = await supabase
      .from("products")
      .select("*")
      .eq("enabled", true)
      .order("display_order", { ascending: true });

    if (productsError) {
      setError(productsError.message);
    } else {
      setProducts((data as Product[]) ?? []);
    }

    setLoadingProducts(false);
  }

  async function book(product: Product) {
    setSubmitting(true);
    setError(null);

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setError("Please log in to book this offer.");
      setSubmitting(false);
      router.push("/login?redirectTo=/");
      return;
    }

    const { error } = await supabase
      .from("offer_claims")
      .insert({
        offer_id: offerId,
        user_id: user.id,
        product_id: product.id,
        status: "pending",
      });

    if (error) {
      setError(
        error.code === "23505"
          ? "You have already booked this offer."
          : error.message
      );
      setSubmitting(false);
      return;
    }

    setBookedGame(product.name);

    // Let the confirmation be seen, then refresh so the home page
    // hides the booked offer from this player.
    setTimeout(() => {
      router.refresh();
    }, 1500);
  }

  const onSignup = variant === "signup";

  /*
   * BOOKED — transient confirmation before the offer disappears.
   */
  if (bookedGame) {
    return (
      <div className="mt-5 rounded-xl bg-green-500/15 px-5 py-4 text-center">
        <p className="text-sm font-extrabold text-green-600">
          ✅ Offer Booked
        </p>
        <p className="mt-1 text-xs font-semibold text-green-700/80">
          Your {bookedGame} booking is waiting for approval.
        </p>
      </div>
    );
  }

  /*
   * GAME SELECTOR
   */
  if (open) {
    return (
      <div className="mt-5 rounded-2xl border border-white/10 bg-base-950/95 p-5 text-center">
        <h3 className="text-lg font-black tracking-tight text-yellow-500">
          Choose Your Game
        </h3>

        <p className="mt-1 text-xs font-medium text-white/70">
          Select the game you want to claim this offer on.
        </p>

        {loadingProducts || submitting ? (
          <div className="py-6 text-sm text-white/60">
            {submitting ? "Booking…" : "Loading games…"}
          </div>
        ) : products.length === 0 ? (
          <div className="py-6 text-sm text-white/60">
            No games are available right now.
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {products.map((product) => (
              <button
                key={product.id}
                type="button"
                onClick={() => book(product)}
                disabled={submitting}
                className="rounded-xl bg-yellow-500/10 px-3 py-3 text-sm font-bold text-yellow-400 transition hover:bg-yellow-500/20 hover:text-yellow-300 disabled:opacity-50"
              >
                {product.name}
              </button>
            ))}
          </div>
        )}

        {error && (
          <p className="mt-3 text-sm font-semibold text-red-400">
            {error}
          </p>
        )}

        {!submitting && (
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setError(null);
            }}
            className="mt-4 rounded-xl bg-white/10 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-white/20"
          >
            Back
          </button>
        )}
      </div>
    );
  }

  /*
   * BUTTON
   */
  return (
    <>
      <button
        type="button"
        onClick={openGameSelector}
        className={
          onSignup
            ? "mt-5 rounded-xl bg-base-950 px-6 py-3 text-sm font-bold text-white transition hover:opacity-90"
            : "mt-4 rounded-xl bg-yellow-500 px-6 py-3 text-sm font-extrabold text-base-950 shadow-[0_0_15px_rgba(234,179,8,0.3)] transition hover:bg-yellow-400"
        }
      >
        {buttonLabel || "Claim Now"}
      </button>

      {error && (
        <p
          className={
            onSignup
              ? "mt-3 text-sm font-semibold text-red-700"
              : "mt-3 text-sm font-semibold text-red-400"
          }
        >
          {error}
        </p>
      )}
    </>
  );
}
