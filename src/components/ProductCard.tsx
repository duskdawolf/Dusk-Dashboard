import Image from "next/image";
import type { Product } from "@/types";

export function ProductCard({ product }: { product: Product }) {
  return (
    <article className="card min-w-0 !p-3 sm:!p-5">
      <div className="relative aspect-square overflow-hidden rounded-2xl bg-white/5">
        <Image
          src={product.image}
          alt={product.name}
          fill
          sizes="(min-width: 1024px) 360px, 50vw"
          className="object-contain p-2"
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-1">
        <h2 className="font-black">{product.name}</h2>
        <span className="text-xs font-black text-dusk-aqua">{product.priceLabel}</span>
      </div>
      <p className="mt-2 text-sm text-slate-300">{product.description}</p>
    </article>
  );
}
