import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BusinessLandingPage } from "@/components/landing/business-landing-page";
import { BUSINESS_LANDINGS, businessOfSlug } from "@/lib/business-landings";
import { BUSINESS_SLUGS, businessPath, SITE_NAME } from "@/lib/site";

export const generateStaticParams = () => Object.values(BUSINESS_SLUGS).map((ramo) => ({ ramo }));

export const generateMetadata = async ({ params }: PageProps<"/para/[ramo]">): Promise<Metadata> => {
  const type = businessOfSlug((await params).ramo);
  if (!type) return {};
  const { who, subtitle } = BUSINESS_LANDINGS[type];
  const title = `Agenda para ${who}`;
  // o openGraph da página troca o do layout inteiro, inclusive a imagem
  const social = { title: `${title} | ${SITE_NAME}`, description: subtitle, images: "/opengraph-image" };
  return {
    title,
    description: subtitle,
    alternates: { canonical: businessPath(type) },
    openGraph: { ...social, siteName: SITE_NAME, locale: "pt_BR", type: "website", url: businessPath(type) },
    twitter: { ...social, card: "summary_large_image" },
  };
};

export default async function Page({ params }: PageProps<"/para/[ramo]">) {
  const type = businessOfSlug((await params).ramo);
  if (!type) notFound();
  return <BusinessLandingPage type={type} />;
}
