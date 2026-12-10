import { OrderView } from "@/components/orders/OrderView";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OrderView viewer="company" api={`/company/parcels/${encodeURIComponent(id)}`} back="/c" />;
}
