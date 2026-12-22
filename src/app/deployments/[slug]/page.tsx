import { cache } from "react";
import { ArrowLeft, CalendarDays, MapPin, Timer } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EditionProjects } from "@/components/convention-directory/EditionProjects";
import { ConventionInformation } from "@/components/convention-directory/ConventionInformation";
import { EditionArt } from "@/components/convention-directory/EditionArt";
import { Countdown } from "@/components/deployments/Countdown";
import { buildWhereToFindDusk } from "@/lib/alpha31/where-to-find-dusk";
import { getIncidentReport } from "@/lib/incident-report";
import { getPublicActivities } from "@/lib/repository";
import {
  DIRECTORY_PLACEHOLDER,
  safePublicUrl,
} from "@/lib/convention-directory/model";
import {
  localTime,
  publicText as text,
  timeZone,
  when,
} from "@/lib/deployments/presentation";
import "./edition.css";

type Props = { params: Promise<{ slug: string }> };
const reportFor = cache(getIncidentReport);
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props) {
  const report = await reportFor((await params).slug);
  if (!report) return {};
  const { event } = report;
  const title = text(event.title);
  const image = event.imageCandidates?.find((src) => safePublicUrl(src));
  const description =
    text(event.description) ||
    [
      title,
      text(event.convention?.location || event.location),
      "A field trip with Dusk Induskries.",
    ]
      .filter(Boolean)
      .join(" · ");
  return {
    title,
    description,
    openGraph: { title, description, ...(image ? { images: [image] } : {}) },
  };
}

export default async function DeploymentPage({ params }: Props) {
  const report = await reportFor((await params).slug);
  if (!report) notFound();
  const { event, caseStudy, media, posts, lifecycle } = report;
  const edition = event.convention;
  const past = lifecycle === "case_study";
  const zone = timeZone(
    edition?.timezone || process.env.DUSK_HOME_TIMEZONE || "America/New_York",
  );
  const timing = when(
    edition || { start_at: event.startAt, end_at: event.endAt, timezone: zone },
  );
  const name = text(edition?.name) || text(event.title) || "Dusk on tour";
  const year = edition?.edition_year;
  const title = year && !name.includes(String(year)) ? name + " " + year : name;
  const location = text(edition?.location) || text(event.location);
  const description = text(event.description);
  const announcement = text(event.title);
  const customTitle =
    announcement &&
    ![name, title].some((v) => v.toLowerCase() === announcement.toLowerCase());
  const [where, activities] = await Promise.all([
    !past ? buildWhereToFindDusk(event.id).catch(() => null) : null,
    edition ? getPublicActivities(edition.id) : [],
  ]);
  const projects = activities.filter((a) => text(a.title));
  const appearances =
    where?.scheduleItems.filter(
      (item) => item.showInFindDusk && text(item.title),
    ) ?? [];
  const notes = Array.from(
    new Set(
      (where?.manualNote || "")
        .split(/[\n•;]/)
        .map((line) => text(line.replace(/^\s*[-*]\s*/, "")))
        .filter(Boolean),
    ),
  );
  const writeup = caseStudy
    ? [
        ["The assignment", text(caseStudy.challenge)],
        ["Our extremely professional response", text(caseStudy.solution)],
        ["Damage report", text(caseStudy.outcome)],
      ].filter(([, body]) => body)
    : [];
  const pictures = (event.imageCandidates ?? []).filter(
    (src) => src !== DIRECTORY_PLACEHOLDER,
  );
  const logos = pictures.filter(
    (v) => v === edition?.logo_url || v === edition?.series_logo_url,
  );
  const intro =
    timing.clock && timing.clock.start <= Date.now() && !past
      ? "The convention is underway. Keep an eye out for big paws and a very professional amount of chaos."
      : past
        ? "Dusk was here. The paperwork survived."
        : timing.status
          ? "Check the organizer’s latest announcement before heading out."
          : "Dusk is heading to " +
            (location.split(",")[0] || "the convention") +
            ". Expect big paws, questionable decisions and a very professional amount of chaos.";
  return (
    <main className="con-page">
      <Link
        className="con-back"
        href={past ? "/deployments/past" : "/deployments/future"}
      >
        <ArrowLeft size={18} />
        {past ? "Case studies" : "Upcoming deployments"}
      </Link>
      <header className="con-hero">
        <EditionArt images={pictures} logos={logos} />
        <div className="con-title">
          <div className="con-kicker">
            Dusk Induskries <i /> {past ? "Field report" : "On tour"}
          </div>
          <h1>{title}</h1>
          <div className="con-dateline">
            {timing.label && (
              <p>
                <CalendarDays />
                {timing.label}
              </p>
            )}
            {location && (
              <p>
                <MapPin />
                {location}
              </p>
            )}
          </div>
          {timing.status ? (
            <strong className="con-count">{timing.status}</strong>
          ) : (
            timing.clock &&
            !past && (
              <strong className="con-count">
                <Timer size={18} />
                <Countdown clock={timing.clock} />
              </strong>
            )
          )}
        </div>
      </header>
      <div className="con-content">
        <div className="con-story">
          <section className="con-intro">
            <h2>
              {customTitle
                ? announcement
                : past
                  ? "Mission debrief"
                  : "A memo from Dusk"}
            </h2>
            <p>
              {description &&
              ![title, announcement, location].includes(description)
                ? description
                : intro}
            </p>
          </section>
          {(appearances.length > 0 || notes.length > 0) && (
            <section>
              <h2>Where to find Dusk</h2>
              {appearances.map((a) => (
                <div key={a.id} className="con-entry">
                  <h3>{text(a.title)}</h3>
                  <p>
                    {[
                      a.startsAt && localTime(a.startsAt, zone),
                      text(a.location),
                      a.role,
                      a.suiting !== "Not suiting" && a.suiting,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
              ))}
              {notes.map((note) => (
                <p className="con-entry" key={note}>
                  {note}
                </p>
              ))}
            </section>
          )}
          {edition && (
            <EditionProjects edition={edition.id} zone={zone}>
              {projects.length > 0
                ? projects.map((a, i) => (
                    <div className="con-entry" key={i}>
                      <h3>
                        {[text(a.project), text(a.title)]
                          .filter(Boolean)
                          .join(" · ")}
                      </h3>
                      <p>
                        {[localTime(a.start, zone), text(a.room)]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                  ))
                : null}
            </EditionProjects>
          )}
          {past &&
            writeup.map(([label, body]) => (
              <section key={label}>
                <h2>{label}</h2>
                <p>{body}</p>
              </section>
            ))}
        </div>
        {edition && <ConventionInformation edition={edition} />}
      </div>
      {past && media.length > 0 && (
        <section className="mt-10">
          <h2>Photographic evidence</h2>
          <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {media.map((item) => (
              <figure key={item.id}>
                <div className="aspect-square overflow-hidden rounded-2xl bg-black/30">
                  {item.kind === "image" ? (
                    <img
                      src={item.url}
                      alt={text(item.altText) || text(item.title)}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <video
                      src={item.url}
                      controls
                      preload="metadata"
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
                <figcaption className="mt-3">
                  <strong>{text(item.title)}</strong>
                  {text(item.caption) && <p>{text(item.caption)}</p>}
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}
      {past && posts.length > 0 && (
        <section className="mt-10">
          <h2>Social dispatches</h2>
          {posts.map((post) => {
            const reach = post.platforms.reduce(
              (n, p) => n + (p.reach ?? p.impressions ?? 0),
              0,
            );
            const engagement = post.platforms.reduce(
              (n, p) =>
                n +
                (p.likes ?? 0) +
                (p.shares ?? 0) +
                (p.comments ?? 0) +
                (p.saves ?? 0),
              0,
            );
            return (
              <article className="con-entry" key={post.id}>
                <h3>{text(post.title)}</h3>
                <p className="whitespace-pre-wrap">{text(post.caption)}</p>
                {(reach > 0 || engagement > 0) && (
                  <p>
                    {[
                      reach > 0 &&
                        reach.toLocaleString("en-US") + " reach or impressions",
                      engagement > 0 &&
                        engagement.toLocaleString("en-US") + " engagements",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
                <div className="flex flex-wrap gap-4">
                  {post.platforms.map((p) =>
                    safePublicUrl(p.url) ? (
                      <a
                        key={p.platform}
                        className="con-out capitalize"
                        href={p.url}
                      >
                        {p.platform === "twitter" ? "X" : text(p.platform)} ↗
                      </a>
                    ) : null,
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}
