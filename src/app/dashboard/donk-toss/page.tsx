import { pinSessionRules } from "@/lib/donk-toss/scoring";
import { TournamentControl } from "./TournamentControl";

export const metadata = { title: "Donk Toss · Master Control" };

export default function TournamentPage() {
  return <TournamentControl defaults={pinSessionRules("defaults").stages} />;
}
