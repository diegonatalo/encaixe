import type { Metadata } from "next";
import { AgendaByKind } from "@/components/agenda-by-kind";

export const metadata: Metadata = { title: "Agenda" };

// depende da sessão (veja app/app/layout.tsx)
export const instant = false;

export default function Page() {
  return <AgendaByKind />;
}
