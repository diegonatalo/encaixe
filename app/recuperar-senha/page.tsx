import type { Metadata } from "next";
import { ForgotPasswordScreen } from "@/components/forgot-password-screen";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: `Esqueci minha senha | ${SITE_NAME}`,
  description: `Peça um link para escolher uma senha nova no ${SITE_NAME}.`,
  alternates: { canonical: "/recuperar-senha" },
  robots: { index: false, follow: true },
};

export default function Page() {
  return <ForgotPasswordScreen />;
}
