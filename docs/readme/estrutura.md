```text
app/              Apenas arquivos de rota: landing (/), uma landing por ramo (/para/...), o app em /app, /entrar, /cadastro, /recuperar-senha, /redefinir-senha, /confirmar-email, /privacidade, /termos e a API de login
components/       Telas e componentes de interface
desktop/          Tela sem conexão do app desktop, com os testes dele
docs/             Fontes do README
e2e/              Testes de ponta a ponta (Playwright); a11y.spec.ts passa o axe nas telas
drizzle/          Migrações do banco (geradas pelo Drizzle)
hooks/            Estado da conta, do estúdio (use-studio), do dia (use-studio-today), tamanho de tela (use-media-query), parâmetros da URL (use-search-params), aviso ao sair sem salvar (use-leave-warning) e tema
lib/              Lógica sem React; lib/schema.ts (zod: o que as Server Actions recebem), lib/limits.ts (limites), lib/studio-store.ts (fila de salvamento), lib/account-rate-limit.ts (gravações por minuto), lib/business-landings.ts (textos das landings por ramo), lib/account-emails.ts, lib/email.ts e lib/email-templates.ts (e-mails da conta pelo Resend: confirmação e troca de senha), lib/db (schema e conexão) e lib/data (leitura e Server Actions)
proxy.ts          Manda para o login quem abre /app sem sessão
public/           Arquivos estáticos
src-tauri/        Janela do app desktop (Tauri, em Rust)
types/            Tipos compartilhados do domínio
```
