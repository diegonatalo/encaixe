import type { Metadata } from "next";
import { ServicesScreen } from "@/components/services-screen";

// depende da sessão (veja app/app/layout.tsx)
export const instant = false;

export const metadata: Metadata = { title: "Serviços" };

export default function Page() {
  return <ServicesScreen />;
}
