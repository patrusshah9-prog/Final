import Link from "next/link";
import type { Product } from "@/types/database";

export default function ProductCard({ product }: { product: Product }) {
  return (
    <Link
      href={`/submit?product=${product.id}`}
      className="card group block cursor-pointer overflow-hidden"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-base-800">
        {product.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.image_url}
            alt={product.name}
            className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-110"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-gray-500">
            No image
          </div>
        )}

        {/* Legibility gradient + gold sheen on hover */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-base-950/80 via-transparent to-transparent" />
        <div className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100" style={{ background: "radial-gradient(ellipse at 50% 0%, rgba(234,184,63,0.18), transparent 60%)" }} />
      </div>

      <div className="p-4">
        <h3 className="font-display text-lg text-gray-50 transition-colors duration-300 group-hover:text-white">
          {product.name}
        </h3>

        {product.offer && (
          <span className="mt-2 inline-block rounded-full border border-accent-500/30 bg-accent-500/10 px-3 py-1 text-xs font-semibold text-accent-300">
            {product.offer}
          </span>
        )}
      </div>
    </Link>
  );
}
