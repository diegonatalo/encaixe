import Link from "next/link";
import { BusinessVisual, TONES } from "@/components/landing/business-visual";
import { Faq } from "@/components/landing/faq";
import { Features } from "@/components/landing/features";
import { FinalCta } from "@/components/landing/final-cta";
import { HowItWorks } from "@/components/landing/how-it-works";
import { PhotoCredits } from "@/components/landing/photo-credits";
import { Privacy } from "@/components/landing/privacy";
import { PublicShell } from "@/components/landing/public-shell";
import { DISPLAY, H2, PILL_OUTLINE, PILL_PRIMARY, SECTION } from "@/components/landing/styles";
import { BUSINESSES, BUSINESS_ORDER } from "@/lib/business";
import { BUSINESS_LANDINGS } from "@/lib/business-landings";
import { cn } from "@/lib/cn";
import { AUDIENCES, HERO } from "@/lib/landing";
import { businessPath } from "@/lib/site";
import type { BusinessType } from "@/types/pilates";

/** A landing de um ramo (`/para/...`): a mesma moldura da inicial, com o que vale para ele. */
export const BusinessLandingPage = ({ type }: { type: BusinessType }) => {
  const { who, headline, subtitle, featuresTitle, features, steps, screenshot, faq } = BUSINESS_LANDINGS[type];
  const photos = AUDIENCES.find((audience) => audience.type === type)?.photos ?? [];
  return (
    <PublicShell>
      <main id="conteudo" className="flex-1">
        <section aria-label={headline.join(" ")} className={cn(SECTION, "grid items-center gap-10 pb-8 pt-12 sm:pt-16 lg:grid-cols-2 lg:gap-14")}>
          <div>
            <p className="text-xs font-semibold tracking-[0.18em] text-primary uppercase sm:text-sm">Agenda para {who}</p>
            <h1 className={cn(DISPLAY, "mt-5 text-[clamp(2.5rem,6vw,4.25rem)] font-semibold leading-[1] text-balance")}>
              <span className="block">{headline[0]}</span> <span className="block text-primary">{headline[1]}</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-pretty text-muted">{subtitle}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/cadastro" className={PILL_PRIMARY}>
                Criar conta grátis
              </Link>
              <Link href="/app" className={PILL_OUTLINE}>
                Abrir o app
              </Link>
            </div>
            <p className="mt-3 text-sm text-muted">{HERO.note}</p>
          </div>
          <BusinessVisual
            business={BUSINESSES[type]}
            photos={photos}
            eager
            className={cn("overflow-hidden rounded-[2rem] lg:h-[30rem]", TONES[type])}
          />
        </section>
        <Features title={featuresTitle} items={features} />
        <HowItWorks steps={steps} screenshot={screenshot} />
        <Faq items={faq} />
        <Privacy />
        <nav aria-label="Outros ramos" className={cn(SECTION, "py-20")}>
          <h2 className={H2}>Seu ramo é outro?</h2>
          <ul className="mt-8 flex flex-wrap gap-3">
            {BUSINESS_ORDER.filter((other) => other !== type).map((other) => (
              <li key={other}>
                <Link href={businessPath(other)} className={cn(PILL_OUTLINE, "whitespace-normal!")}>
                  {BUSINESSES[other].label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <FinalCta />
        <PhotoCredits />
      </main>
    </PublicShell>
  );
};
