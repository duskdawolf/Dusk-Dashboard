import Image from "next/image";
import Link from "next/link";
import { ArrowRight, PawPrint, Sparkles } from "lucide-react";

export function LogoHero({ upcoming }: { upcoming: boolean }) {
  return (
    <section className="home-hero">
      <div className="home-width">
        <div className="home-copy">
          <p className="site-eyebrow">
            <Sparkles size={18} aria-hidden /> Dusk Induskries
          </p>
          <h1>
            Corporate polish.
            <br />
            <em>Furry vandalism.</em>
          </h1>
          <p className="home-deck">
            One wolf. An unreasonable amount of luggage. Follow Dusk to conventions, furmeets and
            the occasional Donk Toss.
          </p>
          <div className="home-actions">
            <Link className="site-cta" href={upcoming ? "#on-tour" : "/deployments/past"}>
              {upcoming ? "Find Dusk" : "Case studies"} <ArrowRight size={19} aria-hidden />
            </Link>
            <Link className="site-cta site-secondary" href="/donk-toss">
              Donk Toss
            </Link>
          </div>
        </div>
        <div className="home-art">
          <div className="home-print home-truck">
            <Image
              src="/assets/kimball-truck.jpg"
              width={640}
              height={480}
              sizes="(max-width: 720px) 42vw, 300px"
              alt="Two fursuiters at the Kimball Farm ice cream truck"
            />
          </div>
          <div className="home-print home-wolf">
            <Image
              src="/assets/hero-pool.jpg"
              width={768}
              height={1024}
              priority
              sizes="(max-width: 720px) 58vw, 410px"
              alt="Dusk in a tropical shirt and sunglasses by the pool"
            />
          </div>
          <svg className="home-stars" viewBox="0 0 92 99" fill="currentColor" aria-hidden>
            <path d="M37 0 Q39 35 72 42 Q39 44 30 87 Q31 50 0 42 Q30 40 37 0" />
            <path d="M74 55 Q74 72 92 78 Q75 79 70 99 Q70 81 54 77 Q70 75 74 55" />
          </svg>
          <span className="home-seal" aria-hidden>
            <PawPrint />
          </span>
        </div>
      </div>
    </section>
  );
}
