import type { Metadata } from "next";
import { AgendaScreen } from "@/components/agenda-screen";

export const metadata: Metadata = { title: "Agenda" };

// depende da sessão (veja app/app/layout.tsx)
export const instant = false;

export default function Page() {
  return <AgendaScreen />;
}
