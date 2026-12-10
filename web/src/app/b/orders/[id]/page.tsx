import { OrderView } from "@/components/orders/OrderView";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OrderView viewer="buyer" api={`/buyer/orders/${encodeURIComponent(id)}`} back="/b/orders" />;
}
