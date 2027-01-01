import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { waitUntil } from "@vercel/functions";
import { ACCOUNT_EMAIL_RATE_LIMITS, accountEmailAllowance, accountEmails } from "@/lib/account-emails";
import { consumeRateLimit } from "@/lib/account-rate-limit";
import { deleteAccountLeftovers, scheduleAuthCleanup } from "@/lib/auth-cleanup";
import { scheduleGuestCleanup } from "@/lib/data/retention";
import { db } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import { ACCOUNT_HEADER, NAME_MAX, PASSWORD_MAX, PASSWORD_MIN } from "@/lib/auth-form";
import { guardAccountRoutes, limitUser } from "@/lib/auth-guard";
import { keepSessionCookie } from "@/lib/keep-session-cookie";
import { saveLimitKey } from "@/lib/limits";
import { SITE_NAME, SITE_URL } from "@/lib/site";

/**
 * Os limites (de tentativas e de envio de e-mail) ficam ligados em produção. Os testes E2E
 * criam muitas contas seguidas do mesmo IP e os desligam com AUTH_RATE_LIMIT=off, que
 * nunca vale em produção na Vercel: uma variável configurada por engano não os desliga.
 */
const LIMITS_ON =
  process.env.NODE_ENV === "production" &&
  (process.env.AUTH_RATE_LIMIT !== "off" || process.env.VERCEL_ENV === "production");

// referência adiada: o auth.$context só é lido quando alguém troca a senha
const emails = accountEmails(
  () => auth.$context,
  LIMITS_ON ? accountEmailAllowance(consumeRateLimit) : async () => true,
);

/**
 * Conta com e-mail e senha, com o e-mail confirmado antes de entrar (lib/account-emails.ts).
 * `BETTER_AUTH_SECRET` assina os cookies de sessão.
 * O endereço do site vem de `BETTER_AUTH_URL` (desenvolvimento e testes) ou, na
 * Vercel, do mesmo `SITE_URL` usado no SEO, sem variável a mais.
 */
export const auth = betterAuth({
  appName: SITE_NAME,
  baseURL: process.env.BETTER_AUTH_URL || (process.env.VERCEL ? SITE_URL : undefined),
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
      rateLimit: schema.rateLimit,
    },
    transaction: true,
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: PASSWORD_MIN,
    maxPasswordLength: PASSWORD_MAX,
    ...emails.emailAndPassword,
  },
  // confirmação de e-mail obrigatória e "esqueci minha senha" (lib/account-emails.ts)
  emailVerification: emails.emailVerification,
  // excluir a conta pede a senha, e uma aba antiga não apaga a conta de quem entrou depois
  hooks: { before: guardAccountRoutes({ accountHeader: ACCOUNT_HEADER }) },
  // nome e e-mail com limite de tamanho, no cadastro e na edição (lib/auth-guard.ts);
  // a limpeza do que venceu (lib/auth-cleanup.ts), o nome dos visitantes antigos de todas as
  // contas (lib/data/retention.ts) e o que o Better Auth deixa ao excluir a conta
  databaseHooks: {
    user: {
      create: { before: async (user) => ({ data: limitUser(user, NAME_MAX) }) },
      update: { before: async (user) => ({ data: limitUser(user, NAME_MAX) }) },
      // o contador de gravações da conta (lib/account-rate-limit.ts) e os links de troca
      // de senha saem junto com ela
      delete: {
        after: async (user, ctx) => {
          await ctx?.context.adapter.deleteMany({
            model: "rateLimit",
            where: [{ field: "key", value: saveLimitKey(user.id) }],
          });
          await deleteAccountLeftovers(user, ctx);
        },
      },
    },
    session: {
      create: {
        after: async (_session, ctx) => {
          scheduleAuthCleanup(ctx);
          scheduleGuestCleanup();
        },
      },
    },
  },
  // os e-mails saem depois da resposta: com conta ou sem, "esqueci minha senha" responde
  // no mesmo tempo, sem revelar quem tem conta, e uma falha do Resend vai só para o log
  advanced: {
    backgroundTasks: { handler: waitUntil },
    // o IP do limite de tentativas: na Vercel, o cabeçalho que ela mesma escreve (um
    // x-forwarded-for com vários IPs juntaria todo mundo num balde só)
    ipAddress: { ipAddressHeaders: ["x-vercel-forwarded-for", "x-forwarded-for"] },
  },
  // a senha só muda pelo link do e-mail, que tira os outros aparelhos da conta; a troca
  // pela API (sem tela no app) não tiraria
  disabledPaths: ["/change-password"],
  // excluir a conta apaga tudo em cascata (user_id nas tabelas do app)
  user: { deleteUser: { enabled: true } },
  session: {
    expiresIn: 60 * 60 * 24 * 30, // 30 dias
    updateAge: 60 * 60 * 24, // renova uma vez por dia de uso
  },
  // limite de tentativas por IP (LIMITS_ON), contado no banco para valer em todas as instâncias
  rateLimit: {
    enabled: LIMITS_ON,
    storage: "database",
    modelName: "rateLimit",
    // a senha de quem já está logado não pode ser adivinhada pela exclusão da conta
    // e os pedidos que mandam e-mail têm limite próprio (lib/account-emails.ts)
    customRules: { "/delete-user": { window: 60, max: 5 }, ...ACCOUNT_EMAIL_RATE_LIMITS },
  },
  plugins: [
    keepSessionCookie(),
    // precisa ser o último: grava o cookie quando o login roda numa Server Action
    nextCookies(),
  ],
});
