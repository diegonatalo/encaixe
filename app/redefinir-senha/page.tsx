import type { Metadata } from "next";
import { ResetPasswordScreen } from "@/components/reset-password-screen";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: `Senha nova | ${SITE_NAME}`,
  description: `Escolha uma senha nova para a sua conta do ${SITE_NAME}.`,
  alternates: { canonical: "/redefinir-senha" },
  robots: { index: false, follow: true },
};

export default function Page() {
  return <ResetPasswordScreen />;
}
