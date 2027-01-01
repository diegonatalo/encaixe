// @vitest-environment node
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * O lib/auth.ts de verdade, com o banco trocado pelo adaptador em memória do Better Auth:
 * confere pela API (como qualquer cliente faria) as regras de lib/auth-guard.ts.
 */

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {} }));
// os e-mails da conta ficam numa lista, de onde os testes tiram os links
const sent = vi.hoisted(() => [] as { to: string; subject: string; text: string }[]);
// `hold` segura o envio (um Resend lento), para conferir que a resposta não espera por ele
const mail = vi.hoisted(() => ({ hold: null as Promise<void> | null }));
vi.mock("@/lib/email", () => ({
  sendEmail: async (to: string, content: { subject: string; text: string }) => {
    if (mail.hold) await mail.hold;
    sent.push({ to, subject: content.subject, text: content.text });
  },
}));

// o limite por conta (lib/account-rate-limit.ts) conta em memória, já que o banco é falso
const counts = vi.hoisted(() => new Map<string, number>());
vi.mock("@/lib/account-rate-limit", () => ({
  consumeRateLimit: async (key: string, limit: { max: number }) => {
    counts.set(key, (counts.get(key) ?? 0) + 1);
    return counts.get(key)! <= limit.max;
  },
  clearRateLimit: async (key: string) => void counts.delete(key),
}));

const store = vi.hoisted(() => ({}) as Record<string, Record<string, unknown>[]>);
vi.mock("better-auth/adapters/drizzle", async () => {
  const { memoryAdapter } = await import("better-auth/adapters/memory");
  return { drizzleAdapter: () => memoryAdapter(store) };
});

import { saveLimitKey } from "@/lib/limits";

const ORIGIN = "http://localhost:3000";
const PASSWORD = "senha-de-teste-123";

let auth: typeof import("@/lib/auth").auth;
let SUBJECTS: { confirm: string; reset: string; existing: string };
let ACCOUNT_HEADER: string;

// Importar o Better Auth inteiro leva alguns segundos e passava dos 10 s padrão com a
// máquina ocupada (a suíte toda em paralelo): o passo de preparo tem o seu próprio limite.
const IMPORT_TIMEOUT_MS = 60_000;

beforeAll(async () => {
  vi.stubEnv("BETTER_AUTH_SECRET", "segredo-so-dos-testes-0123456789-abcdefghij");
  vi.stubEnv("BETTER_AUTH_URL", ORIGIN);
  // os limites como em produção (lib/auth.ts só os liga com NODE_ENV=production); os
  // pedidos sem IP, como quase todos aqui, ficam fora do limite de tentativas por IP
  vi.stubEnv("NODE_ENV", "production");
  ({ auth } = await import("@/lib/auth"));
  ({ ACCOUNT_HEADER } = await import("@/lib/auth-form"));
  const templates = await import("@/lib/email-templates");
  const subject = (message: typeof templates.verifyEmailMessage) => message({ url: "" }).subject;
  SUBJECTS = {
    confirm: subject(templates.verifyEmailMessage),
    reset: subject(templates.resetPasswordMessage),
    existing: subject(templates.existingAccountMessage),
  };
}, IMPORT_TIMEOUT_MS);

beforeEach(() => {
  for (const model of ["user", "session", "account", "verification", "rateLimit"]) store[model] = [];
  sent.length = 0;
  mail.hold = null;
  counts.clear();
});

const post = async (path: string, body: object, headers: Record<string, string> = {}) => {
  const response = await auth.handler(
    new Request(`${ORIGIN}/api/auth/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN, ...headers },
      body: JSON.stringify(body),
    }),
  );
  const json = (await response.json().catch(() => null)) as { code?: string } | null;
  const cookie = response.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  return { status: response.status, code: json?.code, cookie };
};

const get = async (url: string, headers: Record<string, string> = {}) => {
  const response = await auth.handler(new Request(url, { headers: { origin: ORIGIN, ...headers } }));
  const cookie = response.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  return { status: response.status, location: response.headers.get("location"), cookie };
};

/** O link do último e-mail mandado para `to`. */
const linkSentTo = (to: string) => {
  const email = sent.findLast((item) => item.to === to);
  const url = email?.text.match(/https?:\/\/\S+/)?.[0];
  if (!email || !url) throw new Error(`nenhum link enviado para ${to}`);
  return { subject: email.subject, url };
};

let count = 0;
const nextEmail = () => `pessoa${++count}@exemplo.test`;
const users = () => store.user as { id: string; name: string; email: string; emailVerified: boolean; image?: string | null }[];

/** Cadastro já confirmado e com sessão aberta, para os testes do que vem depois. */
const signUp = async (name = "Ana") => {
  const email = nextEmail();
  const created = await post("sign-up/email", { name, email, password: PASSWORD });
  if (created.status !== 200) return created;
  const user = users().find((item) => item.email === email)!;
  user.emailVerified = true;
  return post("sign-in/email", { email, password: PASSWORD });
};

describe("cadastro e edição da conta", () => {
  it("recusa nome grande demais no cadastro e não cria a conta", async () => {
    const result = await signUp("a".repeat(200_000));
    expect(result.status).toBe(400);
    expect(result.code).toBe("INVALID_NAME");
    expect(users()).toHaveLength(0);
  });

  // 400 pelo limite, ou 404 no app que desliga o /update-user: nos dois casos, nada é gravado
  it("na edição, não grava nome grande demais nem imagem", async () => {
    const { cookie } = await signUp();
    expect((await post("update-user", { name: "a".repeat(500_000) }, { cookie })).status).not.toBe(200);
    await post("update-user", { image: "x".repeat(100_000) }, { cookie });
    expect(users()[0].name).toBe("Ana");
    expect(users()[0].image ?? null).toBeNull();
  });
});

describe("excluir a conta", () => {
  const remove = (body: object, cookie: string, account = users()[0]?.id) =>
    post("delete-user", body, { cookie, [ACCOUNT_HEADER]: account });

  it("sem a senha, recusa mesmo com a sessão recém-criada", async () => {
    const { cookie } = await signUp();
    const result = await remove({}, cookie);
    expect(result.code).toBe("PASSWORD_REQUIRED");
    expect(users()).toHaveLength(1);
  });

  it("com a senha errada, recusa", async () => {
    const { cookie } = await signUp();
    expect((await remove({ password: "outra-senha-123" }, cookie)).code).toBe("INVALID_PASSWORD");
    expect(users()).toHaveLength(1);
  });

  it("com a tela de outra conta, recusa", async () => {
    const { cookie } = await signUp();
    expect((await remove({ password: PASSWORD }, cookie, "outra-conta")).code).toBe("ACCOUNT_CHANGED");
    expect(users()).toHaveLength(1);
  });

  it("com a senha certa, apaga a conta e o contador de gravações dela", async () => {
    const { cookie } = await signUp();
    const counter = { key: saveLimitKey(users()[0].id), count: 3, lastRequest: 0 };
    store.rateLimit.push({ id: counter.key, ...counter }, { id: "ip", key: "127.0.0.1/sign-in", count: 1, lastRequest: 0 });
    expect((await remove({ password: PASSWORD }, cookie)).status).toBe(200);
    expect(users()).toHaveLength(0);
    // só o contador da conta sai; os limites por IP (inclusive o do próprio pedido) ficam
    const keys = store.rateLimit.map((row) => row.key);
    expect(keys).not.toContain(counter.key);
    expect(keys).toContain("127.0.0.1/sign-in");
  });

  it("não deixa nada da conta: sessões, senha e links de troca de senha", async () => {
    const { cookie } = await signUp();
    const { id, email } = users()[0];
    await post("request-password-reset", { email, redirectTo: "/redefinir-senha" });
    expect(store.verification.some((row) => row.value === id)).toBe(true);
    expect((await remove({ password: PASSWORD }, cookie)).status).toBe(200);
    expect(store.session.filter((row) => row.userId === id)).toEqual([]);
    expect(store.account.filter((row) => row.userId === id)).toEqual([]);
    expect(store.verification.filter((row) => row.value === id)).toEqual([]);
  });
});

describe("confirmação do e-mail", () => {
  it("o cadastro não abre sessão e manda o link; o link confirma e já entra", async () => {
    const email = nextEmail();
    const created = await post("sign-up/email", { name: "Ana", email, password: PASSWORD, callbackURL: "/confirmar-email" });
    expect(created.status).toBe(200);
    expect(created.cookie).not.toContain("session_token");
    expect(users()[0].emailVerified).toBe(false);

    const { subject, url } = linkSentTo(email);
    expect(subject).toBe(SUBJECTS.confirm);
    const opened = await get(url);
    expect(opened.status).toBe(302);
    expect(opened.location).toBe("/confirmar-email");
    expect(opened.cookie).toContain("session_token");
    expect(users()[0].emailVerified).toBe(true);
  });

  it("entrar sem confirmar recusa com EMAIL_NOT_VERIFIED e manda um link novo", async () => {
    const email = nextEmail();
    await post("sign-up/email", { name: "Ana", email, password: PASSWORD });
    sent.length = 0;
    const result = await post("sign-in/email", { email, password: PASSWORD });
    expect(result.status).toBe(403);
    expect(result.code).toBe("EMAIL_NOT_VERIFIED");
    expect(result.cookie).not.toContain("session_token");
    expect(linkSentTo(email).subject).toBe(SUBJECTS.confirm);
  });

  it("com a senha errada, não manda link nenhum", async () => {
    const email = nextEmail();
    await post("sign-up/email", { name: "Ana", email, password: PASSWORD });
    sent.length = 0;
    expect((await post("sign-in/email", { email, password: "outra-senha-123" })).code).toBe("INVALID_EMAIL_OR_PASSWORD");
    expect(sent).toHaveLength(0);
  });

  it("cadastro com e-mail que já tem conta responde igual e avisa a dona da conta por e-mail", async () => {
    const email = nextEmail();
    await post("sign-up/email", { name: "Ana", email, password: PASSWORD });
    sent.length = 0;
    const again = await post("sign-up/email", { name: "Outra", email, password: "outra-senha-123" });
    expect(again.status).toBe(200);
    expect(users()).toHaveLength(1);
    const { subject, url } = linkSentTo(email);
    expect(subject).toBe(SUBJECTS.existing);
    expect(url).toBe(`${ORIGIN}/recuperar-senha`);
  });
});

describe("esqueci minha senha", () => {
  const request = (email: string) =>
    post("request-password-reset", { email, redirectTo: "/redefinir-senha" });

  it("o link troca a senha, confirma o e-mail e tira as outras sessões", async () => {
    const email = nextEmail();
    await post("sign-up/email", { name: "Ana", email, password: PASSWORD });
    expect((await request(email)).status).toBe(200);
    const { subject, url } = linkSentTo(email);
    expect(subject).toBe(SUBJECTS.reset);

    // o link passa pelo Better Auth e volta para a tela com o token
    const opened = await get(url);
    expect(opened.status).toBe(302);
    const token = new URL(opened.location!, ORIGIN).searchParams.get("token");
    expect(new URL(opened.location!, ORIGIN).pathname).toBe("/redefinir-senha");
    expect(token).toBeTruthy();

    const NEW = "senha-nova-456789";
    expect((await post("reset-password", { newPassword: NEW, token })).status).toBe(200);
    expect(users()[0].emailVerified).toBe(true);
    expect((await post("sign-in/email", { email, password: PASSWORD })).code).toBe("INVALID_EMAIL_OR_PASSWORD");
    expect((await post("sign-in/email", { email, password: NEW })).status).toBe(200);
    // o link só vale uma vez
    expect((await post("reset-password", { newPassword: "mais-uma-senha-1", token })).code).toBe("INVALID_TOKEN");
  });

  it("trocar a senha encerra a sessão que já estava aberta", async () => {
    await signUp();
    expect(store.session).toHaveLength(1);
    const email = users()[0].email;
    await request(email);
    const token = new URL((await get(linkSentTo(email).url)).location!, ORIGIN).searchParams.get("token");
    await post("reset-password", { newPassword: "senha-nova-456789", token });
    expect(store.session).toHaveLength(0);
  });

  it("responde sem esperar o envio do e-mail: o tempo não revela quem tem conta", async () => {
    const email = nextEmail();
    await post("sign-up/email", { name: "Ana", email, password: PASSWORD });
    mail.hold = new Promise(() => {}); // o Resend nunca responde
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("a resposta esperou o e-mail (falta advanced.backgroundTasks no lib/auth.ts)")), 3000);
    });
    try {
      expect((await Promise.race([request(email), late])).status).toBe(200);
    } finally {
      clearTimeout(timer);
    }
  });

  it("e-mail sem conta responde igual e não manda nada", async () => {
    const result = await request("ninguem@exemplo.test");
    expect(result.status).toBe(200);
    expect(sent).toHaveLength(0);
  });

  it("o mesmo endereço recebe poucos e-mails, mesmo com pedidos de IPs diferentes", async () => {
    const { ACCOUNT_EMAIL_LIMITS } = await import("@/lib/account-emails");
    await signUp();
    const email = users()[0].email;
    const max = ACCOUNT_EMAIL_LIMITS.perRecipient.max;
    for (let i = 0; i <= max; i++) {
      const ip = { "x-vercel-forwarded-for": `203.0.113.${i + 1}` };
      const result = await post("request-password-reset", { email, redirectTo: "/redefinir-senha" }, ip);
      // a resposta é a mesma: o limite não revela nada
      expect(result.status).toBe(200);
    }
    await vi.waitFor(() => expect(sent.filter((item) => item.to === email)).toHaveLength(max));
  });

  it("token inventado é recusado", async () => {
    expect((await post("reset-password", { newPassword: "senha-nova-456789", token: "inventado" })).code).toBe("INVALID_TOKEN");
  });
});

describe("trocar a senha", () => {
  it("só pelo link do e-mail: a troca pela API, que não tira os outros aparelhos, fica desligada", async () => {
    const { cookie } = await signUp();
    const result = await post("change-password", { currentPassword: PASSWORD, newPassword: "senha-nova-456789" }, { cookie });
    expect(result.status).toBe(404);
    expect((await post("sign-in/email", { email: users()[0].email, password: PASSWORD })).status).toBe(200);
  });
});

describe("o cookie da sessão numa Server Action", () => {
  const DAY_MS = 24 * 60 * 60 * 1000;
  const sessions = () => store.session as { expiresAt: Date }[];
  /** O que o `nextCookies` gravaria depois de `auth.api.getSession`, como em lib/session.ts. */
  const ask = async (cookie: string) => {
    const { headers, response } = await auth.api.getSession({ headers: new Headers({ cookie }), returnHeaders: true });
    return { user: response?.user.email ?? null, cookies: headers?.getSetCookie() ?? [] };
  };

  it("sessão vencida: responde sem ninguém e não mexe no cookie", async () => {
    const { cookie } = await signUp();
    sessions()[0].expiresAt = new Date(Date.now() - 1000);
    expect(await ask(cookie)).toEqual({ user: null, cookies: [] });
  });

  it("sessão encerrada em outro aparelho: idem", async () => {
    const { cookie } = await signUp();
    store.session = [];
    expect(await ask(cookie)).toEqual({ user: null, cookies: [] });
  });

  it("sessão válida: a renovação diária continua gravando o cookie", async () => {
    const { cookie } = await signUp();
    expect((await ask(cookie)).cookies).toEqual([]);
    sessions()[0].expiresAt = new Date(Date.now() + 20 * DAY_MS);
    const { user, cookies } = await ask(cookie);
    expect(user).toBe(users()[0].email);
    expect(cookies.join()).toMatch(/session_token=[^;]+;.*Max-Age=2592000/);
    expect(sessions()[0].expiresAt.getTime()).toBeGreaterThan(Date.now() + 29 * DAY_MS);
  });

  it("pela rota HTTP, o cookie que não vale mais continua saindo", async () => {
    const { cookie } = await signUp();
    store.session = [];
    const response = await auth.handler(new Request(`${ORIGIN}/api/auth/get-session`, { headers: { cookie } }));
    expect(response.headers.getSetCookie().join()).toMatch(/session_token=;.*Max-Age=0/);
  });

  it("vem logo antes do nextCookies, o último", () => {
    expect(auth.options.plugins.map((plugin) => plugin.id).slice(-2)).toEqual(["keep-session-cookie", "next-cookies"]);
  });
});
