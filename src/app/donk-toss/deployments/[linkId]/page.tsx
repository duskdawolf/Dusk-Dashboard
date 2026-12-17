import { Archive } from "@/components/donk-toss/Archive";

export default async function Page({ params }: { params: Promise<{ linkId: string }> }) {
  return (
    <main className="px-4">
      <Archive link={(await params).linkId} />
    </main>
  );
}
