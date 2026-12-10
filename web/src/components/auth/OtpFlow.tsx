"use client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { ApiError } from "@/lib/api/client";
import { useRequestOtp, useVerifyOtp } from "@/lib/api/hooks";
import type { Session } from "@/lib/api/types";
import { formatPhone, normalizePhone } from "@/lib/format";

/** Phone -> 6-digit SMS code. Calls onDone with the new session. */
export function OtpFlow({ onDone }: { onDone: (r: { isNew: boolean; session: Session }) => void }) {
  const t = useTranslations("auth");
  const [phone, setPhone] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState<string | undefined>();
  const [wait, setWait] = useState(0);
  const [phoneErr, setPhoneErr] = useState<string | null>(null);
  const req = useRequestOtp();
  const verify = useVerifyOtp();

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const send = (p: string) =>
    req.mutate(p, {
      onSuccess: (r) => {
        setSentTo(p);
        setDevCode(r.devCode);
        setWait(r.retryInSeconds);
      },
    });

  if (!sentTo) {
    return (
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const p = normalizePhone(phone);
          if (!p) return setPhoneErr(t("phoneInvalid"));
          setPhoneErr(null);
          send(p);
        }}
      >
        <Field label={t("phone")} error={phoneErr ?? (req.error instanceof ApiError ? req.error.message : null)}>
          {(id) => (
            <Input id={id} type="tel" inputMode="tel" autoComplete="tel" dir="ltr" className="num text-start" placeholder={t("phonePlaceholder")}
              value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={!!phoneErr} autoFocus />
          )}
        </Field>
        <Button type="submit" size="lg" block disabled={req.isPending}>{t("sendCode")}</Button>
      </form>
    );
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        verify.mutate({ phone: sentTo, code }, { onSuccess: onDone });
      }}
    >
      <p className="text-[15px] text-muted">{t("codeBody", { phone: formatPhone(sentTo) })}</p>
      <Field label={t("code")} error={verify.error instanceof ApiError ? verify.error.message : null}>
        {(id) => (
          <Input id={id} inputMode="numeric" autoComplete="one-time-code" dir="ltr" maxLength={6} className="num text-center text-2xl font-bold tracking-[.5em]"
            value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} aria-invalid={verify.isError} autoFocus />
        )}
      </Field>
      {devCode ? <p className="rounded-[12px] bg-chip-pending-bg px-4 py-3 text-sm font-bold text-chip-pending-fg">{t("devCode", { code: devCode })}</p> : null}
      <Button type="submit" size="lg" block disabled={code.length !== 6 || verify.isPending}>{t("verify")}</Button>
      <div className="flex flex-wrap justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={() => { setSentTo(null); setCode(""); }}>{t("changePhone")}</Button>
        <Button variant="ghost" size="sm" disabled={wait > 0 || req.isPending} onClick={() => send(sentTo)}>
          {wait > 0 ? t("resendIn", { s: wait }) : t("resend")}
        </Button>
      </div>
    </form>
  );
}
