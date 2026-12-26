import Link from "next/link";
import { BusinessVisual, TONES } from "@/components/landing/business-visual";
import { DISPLAY, H2, SECTION } from "@/components/landing/styles";
import { BUSINESSES } from "@/lib/business";
import { cn } from "@/lib/cn";
import { AUDIENCES } from "@/lib/landing";
import { BUSINESS_LANDINGS } from "@/lib/business-landings";
import { businessPath } from "@/lib/site";

export const Audiences = () => (
  <section id="para-quem" aria-label="O app fala a língua do seu negócio" className="scroll-mt-20 py-20 sm:py-28">
    <div className={SECTION}>
      <div className="grid gap-5 md:grid-cols-2 md:items-end md:gap-14">
        <h2 className={H2}>
          O app fala a língua do seu negócio
        </h2>
        <p className="text-lg text-pretty text-muted">
          Você escolhe o ramo ao criar a conta. Aluno, paciente ou cliente: os nomes e a ficha mudam junto com ele.
        </p>
      </div>

      {/* A partir de `md`, os cartões se empilham ao rolar, como horários se encaixando. */}
      <ul className="mt-12 flex flex-col gap-5 md:mt-16 md:gap-8">
        {AUDIENCES.map(({ type, text, photos }, index) => {
          const business = BUSINESSES[type];
          return (
            <li key={type} className="md:sticky" style={{ top: `${5.5 + index * 0.75}rem` }}>
              <article
                className={cn("grid overflow-hidden rounded-[2rem] md:h-[27rem] md:grid-cols-[1fr_1.2fr]", TONES[type])}
              >
                <div className="flex flex-col justify-center gap-5 p-6 sm:p-9 lg:p-12">
                  <h3 className={cn(DISPLAY, "text-3xl font-semibold leading-[1.05] text-balance lg:text-5xl")}>
                    {business.label}
                  </h3>
                  <p className="text-pretty lg:text-lg">{text}</p>
                  <ul aria-label="Como o app chama" className="flex flex-wrap gap-2 text-sm font-medium">
                    {[business.client.many, business.session.many, business.oneOff.label.toLowerCase()].map((word) => (
                      <li key={word} className="rounded-full border border-current/30 px-3 py-1">
                        {word}
                      </li>
                    ))}
                  </ul>
                  <Link
                    href={businessPath(type)}
                    className="self-start rounded py-2 font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4"
                  >
                    Ver o Encaixe para {BUSINESS_LANDINGS[type].who}
                  </Link>
                </div>
                <BusinessVisual
                  business={business}
                  photos={photos}
                  className="order-first md:order-none md:h-auto md:min-h-0"
                />
              </article>
            </li>
          );
        })}
      </ul>
    </div>
  </section>
);
