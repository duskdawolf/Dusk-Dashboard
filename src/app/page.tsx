import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ArrowUpRight, MapPinned } from "lucide-react";
import { LogoHero } from "@/components/LogoHero";
import { EventCard } from "@/components/EventCard";
import { SocialLinks } from "@/components/SocialLinks";
import { PawprintMap } from "@/components/PawprintMap";
import { getEvents, getSocialLinks } from "@/lib/repository";
import { chronology, mapStop, publicDeployment } from "@/lib/deployments/public";
import "./home.css";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [events, socials] = await Promise.all([getEvents(), getSocialLinks()]);
  const now = Date.now();
  const tour = events
    .map((event) => ({ event, stop: publicDeployment(event, now) }))
    .sort((a, b) => chronology(a.stop, b.stop));
  const stops = tour.map((row) => row.stop);
  const upcoming = stops.filter((stop) => stop.onTour);
  const featured = (
    upcoming.length ? upcoming : stops.filter((stop) => stop.past && !stop.timing.status).reverse()
  ).slice(0, 3);
  const markers = tour.flatMap(({ event, stop }) => mapStop(event, stop));
  return (
    <main className="home">
      <LogoHero upcoming={!!upcoming.length} />
      <div className="home-width">
        {featured.length > 0 && (
          <section id="on-tour" className="home-section">
            <div className="home-heading">
              <h2>{upcoming.length ? "Dusk on tour" : "Recent adventures"}</h2>
              <Link href={upcoming.length ? "/deployments/future" : "/deployments/past"}>
                View all <ArrowRight aria-hidden size={18} />
              </Link>
            </div>
            <div className="tour-list">
              {featured.map((stop, i) => (
                <EventCard key={stop.id} stop={stop} first={i === 0} />
              ))}
            </div>
          </section>
        )}
        <section className="home-section" aria-label="Projects">
          <div className="home-projects">
            <Link href="/donk-toss" className="home-toss">
              <span className="site-eyebrow">Special projects</span>
              <h2>
                Donk Toss <ArrowUpRight aria-hidden />
              </h2>
              <span className="home-ring" aria-hidden />
            </Link>
            <Link href="/sticker-factory" className="home-stickers">
              <span className="site-eyebrow">Custom prints</span>
              <h2>
                Sticker Factory <ArrowUpRight aria-hidden />
              </h2>
              <Image
                src="/assets/sticker-eeepy.png"
                alt=""
                width={208}
                height={180}
                sizes="175px"
              />
            </Link>
          </div>
        </section>
        <section id="travel-map" className="home-section">
          <div className="home-heading">
            <h2>Pawprint map</h2>
            <Link href="/deployments/past">
              Case studies <ArrowRight aria-hidden size={18} />
            </Link>
          </div>
          {markers.length ? (
            <PawprintMap events={markers} />
          ) : (
            <Link href="/deployments/future" className="site-cta site-secondary">
              <MapPinned aria-hidden /> Explore tour dates
            </Link>
          )}
        </section>
        <section id="socials" className="home-section">
          <div className="home-heading">
            <h2>Find Dusk online</h2>
          </div>
          <SocialLinks links={socials} />
        </section>
      </div>
    </main>
  );
}
