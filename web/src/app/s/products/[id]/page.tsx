import { DetailPage } from "@/components/shell/DetailPage";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DetailPage id="s.productDetail" api={`/seller/products/${encodeURIComponent(id)}`} back="/s/products" />;
}
