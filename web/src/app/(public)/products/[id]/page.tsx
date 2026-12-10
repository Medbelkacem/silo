import { PublicDetail } from "@/components/shell/PublicDetail";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PublicDetail api={`/products/${encodeURIComponent(id)}`} titleKey="public.productTitle" back="/search" />;
}
