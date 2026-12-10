import { ProductView } from "@/components/product/ProductView";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <main className="mx-auto max-w-[1180px] px-4 py-8 desk:px-8">
      <ProductView id={id} />
    </main>
  );
}
