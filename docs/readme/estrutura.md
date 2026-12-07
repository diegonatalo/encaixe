```text
app/              Apenas arquivos de rota: landing (/), o app em /app, /entrar, /cadastro, /privacidade, /termos e a API de login
components/       Telas e componentes de interface
docs/             Fontes do README
e2e/              Testes de ponta a ponta (Playwright); a11y.spec.ts passa o axe nas telas
drizzle/          Migrações do banco (geradas pelo Drizzle)
hooks/            Estado da conta, do estúdio (use-studio), do dia (use-studio-today, use-today), tamanho de tela (use-media-query) e tema
lib/              Lógica sem React; lib/schema.ts (zod: o que as Server Actions recebem), lib/limits.ts (limites), lib/account-rate-limit.ts (gravações por minuto), lib/db (schema e conexão) e lib/data (leitura e Server Actions)
proxy.ts          Manda para o login quem abre /app sem sessão
public/           Arquivos estáticos
types/            Tipos compartilhados do domínio
```
