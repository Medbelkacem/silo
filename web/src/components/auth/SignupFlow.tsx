"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import clsx from "clsx";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Field";
import { ListSkeleton } from "@/components/ui/States";
import { ApiError } from "@/lib/api/client";
import { useCreateOrg, useSession } from "@/lib/api/hooks";
import { RoleFlag } from "@/lib/api/types";
import { homeFor } from "@/lib/nav";
import { WILAYAS } from "@/lib/ref/wilayas";
import { OtpFlow } from "./OtpFlow";

const ROLES: RoleFlag[] = ["buyer", "seller", "host", "company", "courier"];

export function SignupFlow() {
  const t = useTranslations();
  const locale = useLocale();
  const sp = useSearchParams();
  const router = useRouter();
  const session = useSession();
  const createOrg = useCreateOrg();

  const initialRoles = (sp.get("roles") ?? "").split(",").filter((r): r is RoleFlag => RoleFlag.safeParse(r).success);
  const [roles, setRoles] = useState<RoleFlag[]>(initialRoles);
  const [rolesDone, setRolesDone] = useState(false);
  const [userName, setUserName] = useState("");
  const [orgName, setOrgName] = useState("");
  const [wilaya, setWilaya] = useState("");
  const [touched, setTouched] = useState(false);

  if (session.isPending) return <ListSkeleton rows={3} />;

  const s = session.data;
  const hasProfile = !!s && (!!s.org || s.memberships.length > 0 || !!s.user.name);
  if (s && hasProfile) {
    router.replace(homeFor(s));
    return <ListSkeleton rows={3} />;
  }

  const header = (title: string, body: string) => (
    <div className="flex flex-col gap-2">
      <h1 className="text-[30px] font-extrabold tracking-[-0.5px]">{title}</h1>
      <p className="text-[15px] text-muted">{body}</p>
    </div>
  );

  // Step 1: roles
  if (!rolesDone || roles.length === 0) {
    return (
      <>
        {header(t("auth.signupTitle"), t("auth.signupRolesBody"))}
        <div className="flex flex-col border-t border-hairline" role="group" aria-label={t("auth.signupTitle")}>
          {ROLES.map((r) => {
            const on = roles.includes(r);
            return (
              <button key={r} type="button" aria-pressed={on}
                onClick={() => setRoles(on ? roles.filter((x) => x !== r) : [...roles, r])}
                className="flex items-start gap-4 border-b border-hairline py-4 text-start hover:bg-paper">
                <span className={clsx("mt-0.5 flex size-6 flex-none items-center justify-center rounded-md", on ? "bg-green text-white" : "bg-sand")}>
                  {on ? <Check size={16} strokeWidth={3} aria-hidden /> : null}
                </span>
                <span className="flex flex-col gap-0.5">
                  <span className="text-base font-extrabold">{t(`roles.${r}`)}</span>
                  <span className="text-sm text-muted">{t(`roles.${r}Desc`)}</span>
                </span>
              </button>
            );
          })}
        </div>
        <Button size="lg" block disabled={roles.length === 0} onClick={() => setRolesDone(true)}>{t("common.continue")}</Button>
        {!s ? (
          <p className="text-sm text-muted">{t("auth.haveAccount")} <Link href="/login" className="font-bold text-green">{t("auth.loginTitle")}</Link></p>
        ) : null}
      </>
    );
  }

  // Step 2: phone
  if (!s) {
    return (
      <>
        {header(t("auth.loginTitle"), t("auth.loginBody"))}
        <OtpFlow onDone={() => undefined} />
      </>
    );
  }

  // Step 3: profile
  const courierOnly = roles.every((r) => r === "courier");
  const nameOk = userName.trim().length >= 2;
  const orgOk = courierOnly || orgName.trim().length >= 2;
  const wilayaOk = courierOnly || !!wilaya;
  return (
    <>
      {header(t("auth.profileTitle"), courierOnly ? t("auth.courierOnlyNote") : t("auth.profileBody"))}
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          setTouched(true);
          if (!nameOk || !orgOk || !wilayaOk) return;
          createOrg.mutate(
            { userName: userName.trim(), orgName: courierOnly ? userName.trim() : orgName.trim(), wilaya: Number(wilaya || 16), roles },
            { onSuccess: (next) => router.replace(courierOnly ? "/k" : homeFor(next)) },
          );
        }}
      >
        <Field label={t("auth.yourName")} error={touched && !nameOk ? t("auth.yourName") : null}>
          {(id) => <Input id={id} autoComplete="name" value={userName} onChange={(e) => setUserName(e.target.value)} aria-invalid={touched && !nameOk} />}
        </Field>
        {!courierOnly ? (
          <>
            <Field label={t("auth.orgName")} error={touched && !orgOk ? t("auth.orgName") : null}>
              {(id) => <Input id={id} autoComplete="organization" value={orgName} onChange={(e) => setOrgName(e.target.value)} aria-invalid={touched && !orgOk} />}
            </Field>
            <Field label={t("auth.orgWilaya")} error={touched && !wilayaOk ? t("auth.chooseWilaya") : null}>
              {(id) => (
                <Select id={id} value={wilaya} onChange={(e) => setWilaya(e.target.value)} aria-invalid={touched && !wilayaOk}>
                  <option value="">{t("auth.chooseWilaya")}</option>
                  {WILAYAS.map((w) => <option key={w.code} value={w.code}>{String(w.code).padStart(2, "0")} · {locale === "ar" ? w.ar : w.fr}</option>)}
                </Select>
              )}
            </Field>
          </>
        ) : null}
        {createOrg.error instanceof ApiError ? <p role="alert" className="text-sm font-semibold text-error">{createOrg.error.message}</p> : null}
        <Button type="submit" size="lg" block disabled={createOrg.isPending}>{t("auth.finish")}</Button>
      </form>
    </>
  );
}
