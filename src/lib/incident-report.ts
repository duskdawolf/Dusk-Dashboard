import { when } from "@/lib/deployments/presentation";
import {
  createAdminSupabaseClient,
  supabaseAdminConfigured,
} from "@/lib/supabase/server";
import { getCaseStudies, getEvents } from "@/lib/repository";
import type { CaseStudy, EventItem } from "@/types";

export type IncidentMedia = {
  id: string;
  title: string;
  kind: "image" | "video";
  url: string;
  altText?: string;
  caption?: string;
};

export type IncidentPost = {
  id: string;
  title: string;
  caption: string;
  publishedAt?: string;
  platforms: {
    platform: string;
    url?: string;
    likes?: number;
    comments?: number;
    shares?: number;
    saves?: number;
    reach?: number;
    impressions?: number;
  }[];
};

export type IncidentReport = {
  event: EventItem;
  caseStudy?: CaseStudy;
  media: IncidentMedia[];
  posts: IncidentPost[];
  lifecycle: "deployment" | "case_study";
};

export async function getIncidentReport(
  slug: string,
): Promise<IncidentReport | null> {
  const events = await getEvents();
  const event = events.find((item) => item.slug === slug);

  if (!event) return null;

  const now = Date.now();
  const boundary =
    (event.convention && when(event.convention).clock?.end) ??
    new Date(event.endAt ?? event.startAt).valueOf();
  const lifecycle =
    Number.isFinite(boundary) && boundary <= now ? "case_study" : "deployment";

  if (lifecycle === "deployment")
    return { event, media: [], posts: [], lifecycle };

  const studies = await getCaseStudies();

  const caseStudy =
    studies.find((item) => item.eventId === event.id) ??
    studies.find((item) => item.slug === slug);

  if (!supabaseAdminConfigured()) {
    return {
      event,
      caseStudy,
      media: [],
      posts: [],
      lifecycle,
    };
  }

  const supabase = createAdminSupabaseClient();

  const [{ data: eventMedia }, { data: legacyMedia }, { data: posts }] =
    await Promise.all([
      supabase
        .from("event_media")
        .select(
          "id,caption_override,sort_order,featured,media:media_id(id,title,kind,url,alt_text,caption,published)",
        )
        .eq("event_id", event.id)
        .order("featured", { ascending: false })
        .order("sort_order", { ascending: true }),
      supabase
        .from("media")
        .select("id,title,kind,url,alt_text,caption")
        .eq("event_id", event.id)
        .eq("published", true)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      supabase
        .from("posts")
        .select(
          "id,title,master_caption,scheduled_at,approved_at,created_at,post_platforms(platform,status,post_url,post_metrics(captured_at,likes,comments,shares,saves,reach,impressions))",
        )
        .eq("event_id", event.id)
        .eq("status", "published")
        .order("created_at", { ascending: false }),
    ]);

  const modern = (eventMedia ?? [])
    .filter((row: any) => row.media?.published === true)
    .map((row: any) => ({
      id: row.media.id,
      title: row.media.title,
      kind: row.media.kind,
      url: row.media.url,
      altText: row.media.alt_text ?? undefined,
      caption: row.caption_override ?? row.media.caption ?? undefined,
    }));

  const media = modern.length
    ? modern
    : (legacyMedia ?? []).map((row: any) => ({
        id: row.id,
        title: row.title,
        kind: row.kind,
        url: row.url,
        altText: row.alt_text ?? undefined,
        caption: row.caption ?? undefined,
      }));

  return {
    event,
    caseStudy,
    media,
    lifecycle,
    posts: (posts ?? []).map((row: any) => ({
      id: row.id,
      title: row.title,
      caption: row.master_caption,
      publishedAt:
        row.scheduled_at ?? row.approved_at ?? row.created_at ?? undefined,
      platforms: (row.post_platforms ?? [])
        .filter((p: any) => p.status === "published")
        .map((platform: any) => {
          const latestMetric = [...(platform.post_metrics ?? [])].sort(
            (a: any, b: any) =>
              new Date(b.captured_at).getTime() -
              new Date(a.captured_at).getTime(),
          )[0];

          return {
            platform: platform.platform,
            url: platform.post_url ?? undefined,
            likes: latestMetric?.likes ?? undefined,
            comments: latestMetric?.comments ?? undefined,
            shares: latestMetric?.shares ?? undefined,
            saves: latestMetric?.saves ?? undefined,
            reach: latestMetric?.reach ?? undefined,
            impressions: latestMetric?.impressions ?? undefined,
          };
        }),
    })),
  };
}
