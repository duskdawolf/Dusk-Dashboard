import { Archive } from "@/components/donk-toss/Archive";

export default async function Page({ params }: { params: Promise<{ editionId: string }> }) {
  return (
    <main className="px-4">
      <Archive edition={(await params).editionId} />
    </main>
  );
}
