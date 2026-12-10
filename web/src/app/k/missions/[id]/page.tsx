import { DetailPage } from "@/components/shell/DetailPage";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DetailPage id="k.missionDetail" api={`/courier/missions/${encodeURIComponent(id)}`} back="/k" />;
}
