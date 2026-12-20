import { publicTournamentsEnabled } from "@/lib/donk-toss/publication";
import { notFound } from "next/navigation";
export const dynamic = "force-dynamic";
import { Preview } from "@/components/donk-toss/Preview";
import "@/components/donk-toss/live.css";
export const metadata = { title: "Donk Toss · Interactive exhibition", robots: { index: false } };
export default function Page() {
  if (!publicTournamentsEnabled()) notFound();
  return <Preview />;
}
