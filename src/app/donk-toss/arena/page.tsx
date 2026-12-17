import { Venue } from "@/components/donk-toss/Products";
import "@/components/donk-toss/live.css";
export const metadata = { title: "Donk Toss · Arena" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const q = await searchParams;
  return <Venue id={q.sessionId ?? ""} />;
}
