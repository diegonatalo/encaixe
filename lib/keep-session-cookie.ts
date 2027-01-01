import type { BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";

/**
 * Não apaga o cookie de uma sessão que não vale mais quando o servidor só a consulta
 * (`auth.api.getSession`). Numa Server Action, o `nextCookies` gravaria essa remoção, o Next
 * renderizaria a rota de novo e o layout mandaria para o login, jogando fora o que estava na
 * tela. Com o cookie no lugar, a ação responde "signed-out" e a tela avisa. Ele não abre nada:
 * a sessão é conferida no banco a cada pedido, e entrar de novo o substitui.
 *
 * Fica logo antes do `nextCookies`, que grava o que sobrar aqui.
 */
export const keepSessionCookie = (): BetterAuthPlugin => ({
  id: "keep-session-cookie",
  hooks: {
    after: [
      {
        matcher: (ctx) => ctx.path === "/get-session",
        handler: createAuthMiddleware(async (ctx) => {
          // pela rota HTTP (`_flag` "router") o cookie vencido sai normalmente
          if ("_flag" in ctx && ctx._flag === "router") return;
          if (!ctx.context.session) ctx.context.responseHeaders?.delete("set-cookie");
        }),
      },
    ],
  },
});
