import { HostRequestDetail } from "@/components/market/Requests";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <HostRequestDetail id={encodeURIComponent(id)} />;
}
