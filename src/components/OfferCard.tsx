import type { Offer } from "@/types/database";
import OfferClaimButton from "@/components/OfferClaimButton";

export default function OfferCard({ offer }: { offer: Offer }) {
  const isSignup = offer.offer_type === "signup";

  if (isSignup) {
    return (
      <div className="card relative overflow-hidden border-accent-500/50 bg-gold-gradient p-6 text-base-950 sm:p-8">
        <p className="text-xs font-bold uppercase tracking-widest opacity-70">
          Signup Bonus
        </p>

        <h3 className="mt-2 text-2xl font-extrabold sm:text-3xl">
          {offer.title}
        </h3>

        {offer.description && (
          <p className="mt-2 max-w-md text-sm font-medium opacity-90 sm:text-base">
            {offer.description}
          </p>
        )}

        <OfferClaimButton
          offerId={offer.id}
          buttonLabel={offer.button_text || "Claim Now"}
          variant="signup"
        />
      </div>
    );
  }

  return (
    <div className="card p-5">
      {offer.offer_type && (
        <p className="text-xs font-semibold uppercase tracking-wide text-ocean-400">
          {offer.offer_type}
        </p>
      )}

      <h3 className="mt-1 text-lg font-bold text-gray-100">
        {offer.title}
      </h3>

      {offer.description && (
        <p className="mt-1 text-sm text-gray-400">
          {offer.description}
        </p>
      )}

      <OfferClaimButton
        offerId={offer.id}
        buttonLabel={offer.button_text || "Claim Now"}
      />
    </div>
  );
}
