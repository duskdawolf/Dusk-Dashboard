import Link from "next/link";
import { StickerPricingCalculator } from "@/components/StickerPricingCalculator";

export const metadata = { title: "Dusk Sticker Factory" };

export default function StickerFactoryPage() {
  return (
    <main className="site-section">
      <p className="site-eyebrow">Custom printing</p>
      <h1 className="site-title">Dusk Sticker Factory</h1>
      <p className="mt-3 max-w-2xl text-lg text-slate-300">
        Bring your art. We’ll handle the sticky part.
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        <a href="#quote" className="site-cta">
          Custom quote
        </a>
        <Link href="/shop" className="site-cta site-secondary">
          Shop stickers
        </Link>
      </div>
      <StickerPricingCalculator />
    </main>
  );
}
