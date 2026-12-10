"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import clsx from "clsx";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Field";
import { ErrorText } from "@/components/ui/Bits";
import { useRegister } from "@/lib/api/hooks";
import { RoleFlag } from "@/lib/api/types";
import { homeFor } from "@/lib/nav";
import { WILAYAS } from "@/lib/ref/wilayas";

const ROLES: RoleFlag[] = ["buyer", "seller", "host", "company", "courier"];

export function SignupFlow() {
  const t = useTranslations();
  const locale = useLocale();
  const sp = useSearchParams();
  const router = useRouter();
  const register = useRegister();

  const preset = RoleFlag.safeParse((sp.get("roles") ?? "").split(",")[0]);
  const [role, setRole] = useState<RoleFlag | null>(preset.success ? preset.data : null);
  const roles: RoleFlag[] = role ? [role] : [];
  const [step, setStep] = useState<"roles" | "form">("roles");
  const [f, setF] = useState({ name: "", email: "", password: "", orgName: "", wilaya: "" });
  const [touched, setTouched] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const header = (title: string, body: string) => (
    <div className="flex flex-col gap-2">
      <h1 className="text-[30px] font-extrabold tracking-[-0.5px]">{title}</h1>
      <p className="text-[15px] text-muted">{body}</p>
    </div>
  );

  if (step === "roles") {
    return (
      <>
        {header(t("auth.signupTitle"), t("auth.signupRolesBody"))}
        <div className="flex flex-col border-t border-hairline" role="radiogroup" aria-label={t("auth.signupTitle")}>
          {ROLES.map((r) => {
            const on = role === r;
            return (
              <button key={r} type="button" role="radio" aria-checked={on} onClick={() => setRole(r)}
                className={clsx("flex items-start gap-4 border-b border-hairline px-2 py-4 text-start", on ? "bg-paper" : "hover:bg-paper")}>
                <span className={clsx("mt-0.5 flex size-6 flex-none items-center justify-center rounded-full", on ? "bg-green text-white" : "bg-sand")}>
                  {on ? <Check size={14} strokeWidth={3} aria-hidden /> : null}
                </span>
                <span className="flex flex-col gap-0.5">
                  <span className="text-base font-extrabold">{t(`roles.${r}`)}</span>
                  <span className="text-sm text-muted">{t(`roles.${r}Desc`)}</span>
                </span>
              </button>
            );
          })}
        </div>
        <Button size="lg" block disabled={!role} onClick={() => setStep("form")}>{t("common.continue")}</Button>
        <p className="text-sm text-muted">{t("auth.haveAccount")} <Link href="/login" className="font-bold text-green">{t("auth.loginTitle")}</Link></p>
      </>
    );
  }

  const courierOnly = roles.every((r) => r === "courier");
  const errs = {
    name: f.name.trim().length < 2,
    email: !/^\S+@\S+\.\S+$/.test(f.email),
    password: f.password.length < 8,
    orgName: !courierOnly && f.orgName.trim().length < 2,
    wilaya: !courierOnly && !f.wilaya,
  };
  const show = (k: keyof typeof errs) => touched && errs[k];

  return (
    <>
      {header(t("auth.profileTitle"), courierOnly ? t("auth.courierOnlyNote") : t("auth.profileBody"))}
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setTouched(true);
          if (Object.values(errs).some(Boolean)) return;
          register.mutate(
            { name: f.name.trim(), email: f.email.trim(), password: f.password, roles,
              ...(courierOnly ? {} : { orgName: f.orgName.trim(), wilaya: Number(f.wilaya) }) },
            { onSuccess: (s) => router.replace(homeFor(s)) },
          );
        }}
      >
        <Field label={t("auth.yourName")} error={show("name") ? t("common.required") : null}>
          {(id) => <Input id={id} autoComplete="name" value={f.name} onChange={set("name")} aria-invalid={show("name")} />}
        </Field>
        <Field label={t("auth.email")} error={show("email") ? t("auth.emailInvalid") : null}>
          {(id) => <Input id={id} type="email" autoComplete="email" dir="ltr" className="text-start" value={f.email} onChange={set("email")} aria-invalid={show("email")} />}
        </Field>
        <Field label={t("auth.password")} error={show("password") ? t("auth.passwordTooShort") : null} hint={t("auth.passwordHint")}>
          {(id) => <Input id={id} type="password" autoComplete="new-password" dir="ltr" className="text-start" value={f.password} onChange={set("password")} aria-invalid={show("password")} />}
        </Field>
        {!courierOnly ? (
          <>
            <Field label={t("auth.orgName")} error={show("orgName") ? t("common.required") : null}>
              {(id) => <Input id={id} autoComplete="organization" value={f.orgName} onChange={set("orgName")} aria-invalid={show("orgName")} />}
            </Field>
            <Field label={t("auth.orgWilaya")} error={show("wilaya") ? t("auth.chooseWilaya") : null}>
              {(id) => (
                <Select id={id} value={f.wilaya} onChange={set("wilaya")} aria-invalid={show("wilaya")}>
                  <option value="">{t("auth.chooseWilaya")}</option>
                  {WILAYAS.map((w) => <option key={w.code} value={w.code}>{String(w.code).padStart(2, "0")} · {locale === "ar" ? w.ar : w.fr}</option>)}
                </Select>
              )}
            </Field>
          </>
        ) : null}
        <ErrorText error={register.error} />
        <div className="flex gap-3">
          <Button variant="secondary" size="lg" onClick={() => setStep("roles")}>{t("common.back")}</Button>
          <Button type="submit" size="lg" block disabled={register.isPending}>{t("auth.register")}</Button>
        </div>
      </form>
    </>
  );
}
