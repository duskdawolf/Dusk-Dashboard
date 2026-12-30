import { ArrowUpRight, Hotel, MapPin, Sparkles } from "lucide-react";
import {
  safePublicUrl,
  type PublicEdition,
} from "@/lib/convention-directory/model";
import {
  localTime,
  publicText,
  venueMap,
  when,
} from "@/lib/deployments/presentation";

export function EditionSummary({ edition: e }: { edition: PublicEdition }) {
  const timing = when(e);
  return (
    <div className="grid gap-1 text-sm text-slate-300">
      <strong className="text-base text-white">{e.name}</strong>
      <p>
        {[timing.status, timing.label, e.location].filter(Boolean).join(" · ")}
      </p>
      {e.venue_name && <p>{e.venue_name}</p>}
      {e.theme && <p>Theme · {e.theme}</p>}
    </div>
  );
}

export function ConventionInformation({
  edition: e,
  compact = false,
}: {
  edition: PublicEdition;
  compact?: boolean;
}) {
  const used = new Set<string>();
  const unique = (value: unknown) => {
    const url = safePublicUrl(value);
    if (!url || used.has(url)) return null;
    used.add(url);
    return url;
  };
  const facts = new Set([e.location, e.name, e.series_name].map(publicText));
  const text = (value: unknown) => {
    const line = publicText(value);
    if (!line || facts.has(line)) return "";
    facts.add(line);
    return line;
  };
  const venue = text(e.venue_name),
    address = text(e.venue_address),
    theme = text(e.theme);
  const notes = [
    ["Registration", text(e.registration_info)],
    ["Schedule", text(e.schedule_info)],
    ["Policies", text(e.policies_info)],
  ].filter(([, value]) => value);
  const map = venueMap(e);
  const links = [
    ["Convention website", e.website_url],
    ["Registration", e.registration_url],
    ["Official schedule", e.schedule_url],
    ["Convention policies", e.policies_url],
    ["Official social page", e.social_url],
  ].flatMap(([label, value]) => {
    const url = unique(value);
    return url ? [{ label, url }] : [];
  });
  const hotels = (e.hotels ?? []).flatMap((h) => {
    const name = publicText(h.name);
    if (!name || (!compact && h.role === "staff")) return [];
    const booking = unique(h.booking_url);
    const opens =
      h.booking_opens_at && localTime(h.booking_opens_at, e.timezone);
    const closes =
      h.booking_closes_at && localTime(h.booking_closes_at, e.timezone);
    return [
      {
        name,
        booking,
        opens,
        closes,
        address: publicText(h.address),
        info: publicText(h.block_info),
        source: h.source_url,
      },
    ];
  });
  const sources = [
    ...(e.sources ?? []).map((s) => s.url),
    ...hotels.map((h) => h.source),
  ].flatMap((value) => {
    const url = unique(value);
    return url ? [url] : [];
  });
  if (compact)
    return (
      <div className="grid gap-2">
        <EditionSummary edition={e} />
        <details>
          <summary className="py-3 font-semibold text-dusk-aqua">
            Official details and sources
          </summary>
          <div className="grid gap-2 text-sm text-slate-300">
            {address && <p>{address}</p>}
            {map && (
              <a
                href={map}
                target="_blank"
                rel="noreferrer"
                className="con-out"
              >
                Venue map <ArrowUpRight aria-hidden />
              </a>
            )}
            {notes.map(([label, value]) => (
              <p key={label}>
                <strong>{label}</strong> · {value}
              </p>
            ))}
            {links.map(({ label, url }) => (
              <a
                key={url}
                href={url}
                target="_blank"
                rel="noreferrer"
                className="ops-quiet"
              >
                {label}
              </a>
            ))}
            {hotels.map((h, i) => (
              <div key={i}>
                <strong>{h.name}</strong>
                {h.address && <p>{h.address}</p>}
                {h.info && <p>{h.info}</p>}
                {h.opens && <p>Opens {h.opens}</p>}
                {h.closes && <p>Closes {h.closes}</p>}
                {h.booking && (
                  <a
                    className="ops-quiet"
                    href={h.booking}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Booking information
                  </a>
                )}
              </div>
            ))}
            {sources.map((url) => (
              <a
                className="block break-all py-3 text-dusk-aqua"
                key={url}
                href={url}
                target="_blank"
                rel="noreferrer"
              >
                {url}
              </a>
            ))}
            {e.verified_at && (
              <p>Last checked {localTime(e.verified_at, e.timezone)}</p>
            )}
          </div>
        </details>
      </div>
    );
  if (
    !venue &&
    !address &&
    !theme &&
    !links.length &&
    !hotels.length &&
    !notes.length &&
    !sources.length
  )
    return null;
  return (
    <section className="con-guide">
      <h2>Convention guide</h2>
      {(venue || address) && (
        <div className="con-fact">
          <MapPin aria-hidden />
          <div>
            <h3>Venue</h3>
            {venue && <p>{venue}</p>}
            {address && <p>{address}</p>}
            {map && (
              <a
                href={map}
                target="_blank"
                rel="noreferrer"
                className="con-out"
              >
                Venue map <ArrowUpRight aria-hidden />
              </a>
            )}
          </div>
        </div>
      )}
      {theme && (
        <div className="con-fact">
          <Sparkles aria-hidden />
          <div>
            <h3>Theme</h3>
            <p>{theme}</p>
          </div>
        </div>
      )}
      {notes.map(([title, description]) => (
        <div className="mt-4" key={title}>
          <h3>{title}</h3>
          <p>{description}</p>
        </div>
      ))}
      {hotels.length > 0 && (
        <details className="con-hotels">
          <summary>Official hotels ({hotels.length})</summary>
          {hotels.map((h, i) => (
            <div className="con-fact" key={i}>
              <Hotel aria-hidden />
              <div>
                <h3>{h.name}</h3>
                {h.address && <p>{h.address}</p>}
                {h.info && <p>{h.info}</p>}
                {h.opens && <p>Booking opens {h.opens}</p>}
                {h.closes && <p>Booking closes {h.closes}</p>}
                {h.booking && (
                  <a href={h.booking} className="con-out">
                    Booking information <ArrowUpRight />
                  </a>
                )}
              </div>
            </div>
          ))}
        </details>
      )}
      {links.length > 0 && (
        <nav aria-label="Official convention links" className="con-links">
          {links.map(({ label, url }) => (
            <a href={url} key={url}>
              {label}
              <ArrowUpRight aria-hidden />
            </a>
          ))}
        </nav>
      )}
      {sources.length > 0 && (
        <details className="con-sources">
          <summary>Sources</summary>
          {sources.map((url, i) => (
            <a key={url} className="con-out" href={url}>
              {new URL(url).hostname.replace(/^www\./, "")}
              {sources.length > 1 ? " · Reference " + (i + 1) : ""}
              <ArrowUpRight aria-hidden />
            </a>
          ))}
        </details>
      )}
    </section>
  );
}
