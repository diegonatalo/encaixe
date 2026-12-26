/**
 * URL pública do site, sem barra final. Também é o endereço do login na Vercel
 * (lib/auth.ts). Para outro domínio, defina NEXT_PUBLIC_SITE_URL no build.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://dn-encaixe.vercel.app"
).replace(/\/+$/, "");

export const SITE_NAME = "Encaixe";
export const SITE_DESCRIPTION =
  "Agenda, fichas e mensalidades para quem atende com hora marcada: estúdios, personal, professores, psicólogos, barbearias, manicures e salões.";

/**
 * Rotas públicas: aparecem na busca e no sitemap. As telas do app (com dados dos alunos) e as da
 * conta pedem noindex nos próprios metadados.
 */
export const ROUTES = ["/", "/privacidade", "/termos", "/termos/consentimento"];

/**
 * Contato para pedidos sobre dados pessoais (LGPD, art. 18), mostrado em `/privacidade`.
 * Caixa única dos projetos; o `+encaixe` separa os pedidos deste app.
 */
export const PRIVACY_EMAIL = "contato.diegonatalo+encaixe@gmail.com";

/** Repositório público, no rodapé. */
export const SOURCE_URL = "https://github.com/diegonatalo/encaixe";
