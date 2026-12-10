"use client";

import { useId } from "react";
import Link from "next/link";
import { AccountSection } from "@/components/account-section";
import { BusinessPicker } from "@/components/business-picker";
import { ExportButton } from "@/components/export-button";
import { CARD } from "@/components/form-styles";
import { useAccount } from "@/hooks/use-account";
import { useStudio } from "@/hooks/use-studio";
import { todayKey } from "@/lib/dates";
import { accountExport, exportFileName } from "@/lib/export";
import { SITE_NAME } from "@/lib/site";

/** Aba "Conta": quem está logado, os dados da conta, o ramo do negócio, sair e excluir a conta. */
export const AccountScreen = () => {
  const id = useId();
  const account = useAccount();
  const { settings, slots, chooseBusiness, plans, students, bookings, blockedPeriods, payments, business } = useStudio();

  /** Tudo o que a conta guarda, num arquivo JSON (portabilidade, LGPD art. 18, V). */
  const makeFile = () => {
    const exportedAt = todayKey(settings.timeZone);
    const data = accountExport(account, { settings, plans, slots, students, bookings, blockedPeriods, payments }, exportedAt);
    return {
      name: exportFileName([SITE_NAME, "dados"], exportedAt, "json"),
      content: `${JSON.stringify(data, null, 2)}\n`,
      type: "application/json",
    };
  };

  return (
    <main className="flex flex-col gap-8">
      <h1 className="text-3xl font-semibold">Conta</h1>
      <AccountSection />
      <section aria-labelledby={`${id}-data-title`} className={`${CARD} flex flex-col gap-3 p-4 sm:p-5`}>
        <h2 id={`${id}-data-title`} className="text-2xl font-semibold">
          Seus dados
        </h2>
        <p className="text-sm text-muted">
          Um arquivo com tudo o que a conta guarda: nome e e-mail, configurações, horários, planos, fichas, agenda e
          pagamentos. Para entregar a ficha de um {business.client.one}, use &quot;Baixar ficha&quot; na ficha dele.
          Veja também a{" "}
          <Link href="/privacidade" className="font-medium text-fg underline underline-offset-2">
            política de privacidade
          </Link>
          .
        </p>
        <ExportButton
          label="Baixar meus dados"
          makeFile={makeFile}
          warning={
            <p>
              {business.sensitive
                ? `O arquivo tem as fichas dos ${business.client.many}, com os dados de saúde, e sai do app sem senha.`
                : `O arquivo tem as fichas dos ${business.client.many} e sai do app sem senha.`}{" "}
              Guarde num lugar seguro e não envie a ninguém.
            </p>
          }
        />
      </section>
      <section aria-labelledby={`${id}-business-title`} className={`${CARD} flex flex-col gap-3 p-4 sm:p-5`}>
        <h2 id={`${id}-business-title`} className="text-2xl font-semibold">
          Tipo de negócio
        </h2>
        <p className="text-sm text-muted">
          Muda os nomes no app e os campos da ficha. Nada do que já foi cadastrado é apagado.
          {slots.length > 0 ? " A duração e as vagas dos horários continuam como estão." : ""}
        </p>
        <BusinessPicker
          legend="Ramo"
          current={settings.businessType}
          submitLabel="Trocar o tipo de negócio"
          onPick={chooseBusiness}
        />
      </section>
    </main>
  );
};
