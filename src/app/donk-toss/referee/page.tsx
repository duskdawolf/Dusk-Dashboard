import { Official } from "@/components/donk-toss/Products";
import "@/components/donk-toss/live.css";
export const metadata = { title: "Donk Toss · Referee", manifest: "/donk-toss/referee.webmanifest" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const q = await searchParams;
  return <Official id={q.sessionId ?? ""} court={q.court ?? ""} />;
}
