import { DetailPage } from "@/components/shell/DetailPage";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DetailPage id="b.requestDetail" api={`/buyer/requests/${encodeURIComponent(id)}`} back="/b/requests" />;
}
