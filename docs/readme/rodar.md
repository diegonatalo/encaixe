Requer [Node.js](https://nodejs.org) 24 ou mais novo e [pnpm](https://pnpm.io).

```bash
git clone https://github.com/diegonatalo/encaixe.git
cd encaixe
pnpm install
cp .env.example .env.local   # preencha o banco e o segredo
pnpm db:migrate
pnpm dev        # http://localhost:3000
```

| Comando | O que faz |
|---|---|
| `pnpm dev` | Servidor de desenvolvimento |
| `pnpm build` | Gera o build de produção |
| `pnpm start` | Serve o build de produção |
| `pnpm lint` | Roda o ESLint |
| `pnpm test` | Roda os testes |
| `pnpm test:watch` | Roda os testes e reexecuta ao salvar |
| `pnpm test:coverage` | Roda os testes com relatório de cobertura |
| `pnpm test:e2e` | Roda os testes de ponta a ponta (Playwright) |
| `pnpm desktop:dev` | Abre a janela do app desktop, com o site publicado |
| `pnpm desktop:build` | Gera o instalador para o sistema em que roda |
| `pnpm desktop:lint` | Confere o código em Rust (rustfmt e clippy) |
| `pnpm desktop:test` | Roda os testes em Rust |
| `pnpm desktop:e2e` | Testa o app desktop gerado (só no Windows) |
| `pnpm db:generate` | Gera uma migração a partir do `lib/db/schema.ts` |
| `pnpm db:migrate` | Aplica as migrações no banco do `.env.local` |
| `pnpm vercel-build` | Migrações e build, usado pela Vercel |

### Variáveis de ambiente

Veja [`.env.example`](.env.example).

| Variável | Descrição | Se não definir |
|---|---|---|
| `DATABASE_URL` | URL do Postgres (Neon), com pooler. Em desenvolvimento, use uma branch `dev`, nunca a de produção, num banco com nome terminado em `_dev` (senão o `pnpm dev`, o E2E e as migrações param). | O app não abre |
| `DATABASE_URL_UNPOOLED` | URL sem pooler, usada pelas migrações. | As migrações usam a `DATABASE_URL` |
| `BETTER_AUTH_SECRET` | Segredo que assina os cookies de sessão. Gere com `openssl rand -base64 32`, um por ambiente. | Em produção, o login e o app dão erro |
| `BETTER_AUTH_URL` | Endereço do site em desenvolvimento e nos testes, sem barra no final. Na Vercel não precisa: vale o `SITE_URL`. | Better Auth deduz pela requisição e avisa no log |
| `RESEND_API_KEY` | Chave do [Resend](https://resend.com) (permissão "Sending access"), para os e-mails de confirmação e de troca de senha, enviados por `nao-responda@mail.diegonatalo.dev`. | Em desenvolvimento, o e-mail (com o link) aparece no terminal do `pnpm dev`; na Vercel, o cadastro e o "esqueci minha senha" dão erro |
| `NEXT_PUBLIC_SITE_URL` | URL pública do site, usada nas tags Open Graph, no `robots.txt` e no `sitemap.xml`. Sem barra no final. | Usa `https://dn-encaixe.vercel.app` |
