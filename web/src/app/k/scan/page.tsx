"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { ScanLine } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/States";

// Camera scanning (html5-qrcode) and the offline queue land in milestone 6; the typed fallback is here now.
export default function Scan() {
  const t = useTranslations("courier");
  const [code, setCode] = useState("");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("scanTitle")} />
      <div className="flex aspect-square w-full max-w-[420px] items-center justify-center rounded-[24px] bg-ink text-paper">
        <ScanLine size={64} strokeWidth={1.6} aria-hidden />
      </div>
      <form className="flex max-w-[420px] flex-col gap-3" onSubmit={(e) => e.preventDefault()}>
        <Field label={t("scanTyped")}>
          {(id) => <Input id={id} dir="ltr" className="num uppercase" placeholder={t("scanPlaceholder")} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />}
        </Field>
        <Button type="submit" variant="strong" size="lg" disabled={code.trim().length < 6}>{t("scanTitle")}</Button>
      </form>
    </div>
  );
}
