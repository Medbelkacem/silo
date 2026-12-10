"use client";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Button, ButtonLink } from "@/components/ui/Button";
import { useAddRole } from "@/lib/api/hooks";
import type { Session } from "@/lib/api/types";
import { formatPhone } from "@/lib/format";
import { AREA_ROLE, type Area } from "@/lib/nav";

export function AreaGuard({ area, session, allowed, children }: { area: Area; session: Session; allowed: boolean; children: ReactNode }) {
  const t = useTranslations();
  const addRole = useAddRole();
  if (allowed) return <>{children}</>;

  const box = (title: string, body: ReactNode, action?: ReactNode) => (
    <div className="flex max-w-[560px] flex-col items-start gap-4 py-6">
      <h1 className="text-[26px] font-extrabold leading-[34px] tracking-[-0.5px]">{title}</h1>
      <p className="text-[15px] leading-6 text-muted">{body}</p>
      {action}
    </div>
  );

  if (area === "a") return box(t("common.notFoundTitle"), t("guard.adminOnly"), <ButtonLink href="/" variant="secondary">{t("common.home")}</ButtonLink>);
  if (area === "k")
    return box(t("guard.courierUnlinkedTitle"), t("guard.courierUnlinkedBody", { phone: formatPhone(session.user.phone) }));
  if (!session.org) return box(t("guard.noOrgTitle"), t("guard.noOrgBody"), <ButtonLink href="/signup?step=profile">{t("guard.finishSignup")}</ButtonLink>);

  const role = AREA_ROLE[area] as "buyer" | "seller" | "host" | "company";
  const roleName = t(`roles.${role}`);
  return box(
    t("guard.noRoleTitle"),
    t("guard.noRoleBody", { org: session.org.name, role: roleName }),
    <Button disabled={addRole.isPending} onClick={() => addRole.mutate(role)}>{t("guard.addRole", { role: roleName })}</Button>,
  );
}
