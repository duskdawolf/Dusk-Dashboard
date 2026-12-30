import Link from "next/link";
import { ProductCard } from "@/components/ProductCard";
import { getProducts } from "@/lib/repository";

export const metadata = { title: "Dusk Shop" };

export default async function ShopPage() {
  const products = await getProducts();
  return (
    <main className="site-section">
      <div className="site-eyebrow">Consumer Products Division</div>
      <h1 className="site-title">The Dusk Shop</h1>
      <p className="mt-5 max-w-3xl text-lg text-slate-400">
        Stickers and other objects management probably shouldn’t have approved.
      </p>
      <Link className="site-cta site-secondary mt-4" href="/sticker-factory">
        Print your own stickers →
      </Link>
      <div className="mt-7 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
        {products.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </main>
  );
}
