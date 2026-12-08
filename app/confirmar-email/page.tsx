import type { Metadata } from "next";
import { ConfirmEmailScreen } from "@/components/confirm-email-screen";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: `Confirmar e-mail | ${SITE_NAME}`,
  description: `Confirmação do e-mail da sua conta do ${SITE_NAME}.`,
  alternates: { canonical: "/confirmar-email" },
  robots: { index: false, follow: true },
};

export default function Page() {
  return <ConfirmEmailScreen />;
}
