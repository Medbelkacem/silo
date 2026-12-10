import { getTranslations } from "next-intl/server";
import { PublicHeader } from "@/components/shell/PublicHeader";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("landing");
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />
      <div className="flex-1">{children}</div>
      <footer className="border-t border-hairline">
        <div className="mx-auto max-w-[1180px] px-4 py-6 text-sm text-muted desk:px-8">{t("footer")}</div>
      </footer>
    </div>
  );
}
