import { OrderView } from "@/components/orders/OrderView";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OrderView viewer="seller" api={`/seller/shipments/${encodeURIComponent(id)}`} back="/s/shipments" />;
}
