import { PublicDetail } from "@/components/shell/PublicDetail";

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <PublicDetail api={`/track/${encodeURIComponent(token)}`} titleKey="public.trackTitle" notFoundKey="public.trackNotFound" back="/" />;
}
