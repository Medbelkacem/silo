import { PublicDetail } from "@/components/shell/PublicDetail";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PublicDetail api={`/spaces/${encodeURIComponent(id)}`} titleKey="public.spaceTitle" back="/search?tab=spaces" />;
}
