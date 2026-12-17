import { Spectator } from "@/components/donk-toss/Products";
import "@/components/donk-toss/live.css";
export const metadata = { title: "Donk Toss · Live Center" };
export default async function Page({
  searchParams,
  params,
}: {
  searchParams: Promise<Record<string, string>>;
  params: Promise<{ sessionId: string }>;
}) {
  const q = await searchParams;
  return <Spectator id={(await params).sessionId} match={q.match} />;
}
