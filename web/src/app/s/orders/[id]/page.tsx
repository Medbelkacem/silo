import { DetailPage } from "@/components/shell/DetailPage";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DetailPage id="s.orderDetail" api={`/seller/orders/${encodeURIComponent(id)}`} back="/s/orders" />;
}
