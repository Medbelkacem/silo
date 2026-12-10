import { ProductDetailView } from "@/components/seller/Products";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ProductDetailView id={encodeURIComponent(id)} />;
}
