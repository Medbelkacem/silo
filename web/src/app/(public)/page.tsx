import { getTranslations } from "next-intl/server";
import { SearchBar } from "@/components/search/SearchBar";
import { ButtonLink } from "@/components/ui/Button";

export default async function Landing() {
  const t = await getTranslations("landing");
  const steps = [
    { n: "01", title: t("step1Title"), body: t("step1Body") },
    { n: "02", title: t("step2Title"), body: t("step2Body") },
    { n: "03", title: t("step3Title"), body: t("step3Body") },
  ];
  return (
    <main>
      <section className="mx-auto flex max-w-[1180px] flex-col gap-6 px-4 pb-12 pt-10 md:px-6 desk:px-8 desk:pb-20 desk:pt-20">
        <h1 className="max-w-[18ch] text-[40px] font-extrabold leading-[44px] tracking-[-1.5px] desk:text-[64px] desk:leading-[68px] desk:tracking-[-2.5px]">{t("title")}</h1>
        <p className="max-w-[60ch] text-[17px] leading-7 text-muted">{t("subtitle")}</p>
        <div className="max-w-[760px]"><SearchBar autoFocus /></div>
      </section>
      <section className="border-t border-hairline">
        <div className="mx-auto max-w-[1180px] px-4 py-10 md:px-6 desk:px-8">
          <h2 className="pb-6 text-xs font-bold uppercase tracking-[.5px] text-muted">{t("howTitle")}</h2>
          <ol className="flex flex-col desk:flex-row">
            {steps.map((s, i) => (
              <li key={s.n} className={`flex flex-1 flex-col gap-2 py-5 desk:py-0 ${i ? "border-t border-hairline desk:border-t-0 desk:border-s desk:ps-8" : ""} desk:pe-8`}>
                <span className="num text-sm font-bold text-green">{s.n}</span>
                <h3 className="text-xl font-extrabold tracking-[-0.3px]">{s.title}</h3>
                <p className="text-[15px] leading-6 text-muted">{s.body}</p>
              </li>
            ))}
          </ol>
          <div className="mt-10 flex flex-wrap gap-3 border-t border-hairline pt-8">
            <ButtonLink href="/signup?roles=seller" variant="strong">{t("ctaSell")}</ButtonLink>
            <ButtonLink href="/signup?roles=host" variant="secondary">{t("ctaHost")}</ButtonLink>
            <ButtonLink href="/signup?roles=company" variant="secondary">{t("ctaDeliver")}</ButtonLink>
          </div>
        </div>
      </section>
    </main>
  );
}
