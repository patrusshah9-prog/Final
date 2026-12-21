import { createClient } from "@/lib/supabase/server";
import OfferCard from "./OfferCard";
import type { Offer } from "@/types/database";

export default async function OffersSection() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("offers")
    .select("*")
    .eq("enabled", true)
    .order("display_order", { ascending: true });

  let offers = (data as Offer[]) ?? [];

  // Offers are one-time per player: once a player books an offer
  // it disappears from their home page.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user && offers.length > 0) {
    const { data: claims } = await supabase
      .from("offer_claims")
      .select("offer_id, status")
      .eq("user_id", user.id);

    // RLS already limits this to the player's own claims. Keep only
    // the regular-offer bookings (claimable offers hide themselves),
    // and ignore rejected ones so a rejected player sees the offer
    // again and can book it once more.
    const bookedOfferIds = new Set(
      ((claims as { offer_id: string | null; status: string }[]) ?? [])
        .filter((c) => c.offer_id != null && c.status !== "rejected")
        .map((c) => c.offer_id as string)
    );

    offers = offers.filter(
      (offer) => !bookedOfferIds.has(offer.id)
    );
  }

  // No active offers: hide the section gracefully rather than showing
  // an empty block.
  if (offers.length === 0) return null;

  const signup = offers.find((o) => o.offer_type === "signup");
  const rest = offers.filter((o) => o.id !== signup?.id);

  return (
    <section id="offers">
      <h2 className="mb-4 text-lg font-semibold text-gray-200">Offers</h2>
      <div className="space-y-4">
        {signup && <OfferCard offer={signup} />}
        {rest.length > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rest.map((o) => (
              <OfferCard key={o.id} offer={o} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
