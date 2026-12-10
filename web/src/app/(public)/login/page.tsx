"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { OtpFlow } from "@/components/auth/OtpFlow";
import { homeFor } from "@/lib/nav";

export default function LoginPage() {
  const t = useTranslations("auth");
  const router = useRouter();
  return (
    <main className="mx-auto flex max-w-[440px] flex-col gap-6 px-4 py-10">
      <div className="flex flex-col gap-2">
        <h1 className="text-[30px] font-extrabold tracking-[-0.5px]">{t("loginTitle")}</h1>
        <p className="text-[15px] text-muted">{t("loginBody")}</p>
      </div>
      <OtpFlow
        onDone={({ session }) => {
          const next = new URLSearchParams(window.location.search).get("next");
          const needsProfile = !session.org && session.memberships.length === 0 && !session.user.name && !session.user.isAdmin;
          if (needsProfile) return router.replace("/signup?step=profile");
          router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : homeFor(session));
        }}
      />
      <p className="text-sm text-muted">
        {t("noAccount")} <Link href="/signup" className="font-bold text-green">{t("signupTitle")}</Link>
      </p>
    </main>
  );
}
