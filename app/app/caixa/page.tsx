import type { Metadata } from "next";
import { ServiceOnly } from "@/components/agenda-by-kind";
import { CashScreen } from "@/components/cash-screen";

// depende da sessão (veja app/app/layout.tsx)
export const instant = false;

export const metadata: Metadata = { title: "Caixa" };

export default function Page() {
  return (
    <ServiceOnly title="Caixa">
      <CashScreen />
    </ServiceOnly>
  );
}
