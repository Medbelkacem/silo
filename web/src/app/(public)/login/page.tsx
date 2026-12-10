"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { ErrorText } from "@/components/ui/Bits";
import { useLogin } from "@/lib/api/hooks";
import { homeFor } from "@/lib/nav";

// One-click sample logins: development only, never in a production build.
const DEMO = process.env.NEXT_PUBLIC_DEMO_ACCOUNTS === "enabled" && process.env.NODE_ENV !== "production";
const DEMO_PW = "silo2026";
const DEMO_ACCOUNTS: [string, string][] = [
  ["yacine@elbaraka.silo", "Vendeur · Batna"], ["amel@oranimport.silo", "Vendeur · Oran"], ["nour@boutiquenour.silo", "Vendeur · Sétif"],
  ["sofiane@hautsplateaux.silo", "Propriétaire de stock"], ["karima@express58.silo", "Société de livraison"], ["rachid@livreur.silo", "Livreur"],
  ["admin@equipe.silo", "Admin"],
];

export default function LoginPage() {
  const t = useTranslations("auth");
  const router = useRouter();
  const login = useLogin();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const submit = (e: string, p: string) =>
    login.mutate({ email: e, password: p }, {
      onSuccess: (s) => {
        const next = new URLSearchParams(window.location.search).get("next");
        router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : homeFor(s));
      },
    });

  return (
    <main className="mx-auto flex max-w-[440px] flex-col gap-6 px-4 py-10">
      <div className="flex flex-col gap-2">
        <h1 className="text-[30px] font-extrabold tracking-[-0.5px]">{t("loginTitle")}</h1>
        <p className="text-[15px] text-muted">{t("loginBody")}</p>
      </div>
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); submit(email, password); }}>
        <Field label={t("email")}>
          {(id) => <Input id={id} type="email" autoComplete="email" dir="ltr" className="text-start" required value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />}
        </Field>
        <Field label={t("password")}>
          {(id) => <Input id={id} type="password" autoComplete="current-password" dir="ltr" className="text-start" required value={password} onChange={(e) => setPassword(e.target.value)} />}
        </Field>
        <ErrorText error={login.error} />
        <Button type="submit" size="lg" block disabled={login.isPending}>{t("login")}</Button>
      </form>
      <p className="text-sm text-muted">
        {t("noAccount")} <Link href="/signup" className="font-bold text-green">{t("signupTitle")}</Link>
      </p>
      {DEMO ? (
        <section className="flex flex-col gap-2 border-t border-hairline pt-5">
          <h2 className="text-xs font-bold uppercase tracking-[.5px] text-muted">{t("demoTitle")}</h2>
          <p className="text-sm text-muted">{t("demoBody", { pw: DEMO_PW })}</p>
          <ul className="flex flex-col">
            {DEMO_ACCOUNTS.map(([email, label]) => (
              <li key={email} className="flex items-center justify-between gap-3 border-b border-hairline-soft py-2">
                <span className="flex flex-col">
                  <span className="text-sm font-bold">{label}</span>
                  <span className="num text-xs text-muted">{email}</span>
                </span>
                <Button size="sm" variant="secondary" disabled={login.isPending} onClick={() => submit(email, DEMO_PW)}>{t("useAccount")}</Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}
