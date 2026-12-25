### Testes

```bash
pnpm test
```

Cobrem a lógica em `lib/` (vagas por horário, conflito e geração de horários, vocabulário por ramo, saldo de reposição, a validação com zod do que chega às Server Actions e os e-mails da conta) e o comportamento dos componentes.

Para reexecutar ao salvar: `pnpm test:watch`.

Os testes de ponta a ponta (Playwright, em `e2e/`) abrem o app no Chromium e percorrem os fluxos inteiros com uma conta nova por teste: criar a conta e confirmar pelo link do e-mail, entrar sem confirmar, esqueci minha senha, entrar e sair (também de todos os aparelhos), senha errada, e-mail repetido, isolamento entre contas e excluir a conta; montar a grade, cadastrar um aluno e recarregar; abrir todas as páginas sem erros; e passar o [axe](https://github.com/dequelabs/axe-core) (WCAG 2.1, níveis A e AA) nas telas principais, nos temas claro e escuro, no computador e no celular.

Eles usam o banco do `.env.local` (no CI, um Postgres descartável). Nenhum e-mail de verdade sai dos testes: o servidor grava cada um num arquivo em `.e2e-outbox/`, de onde o teste tira o link.

O `e2e/privacy.spec.ts` cobre o que a política de privacidade promete: a ficha de saúde só grava com o consentimento marcado, baixar a ficha e os dados da conta, mudar o nome, o aviso de clientes inativos e o nome dos experimentais antigos virando "Anônimo".

O `e2e/makeup-credits.spec.ts` confere o saldo de reposições no banco antes e depois de excluir um horário, bloquear uma data, trocar o horário da ficha e matricular um aluno fixo, também com dois aparelhos.

```bash
pnpm exec playwright install chromium   # só na primeira vez
pnpm test:e2e                           # gera o build e testa contra ele
```

Os prints deste README vêm de `e2e/readme-screenshots.spec.ts`, que cria uma conta com dados fictícios, fotografa as telas e exclui a conta. Para refazer, num terminal bash, rode o comando abaixo e depois o `build` do readme-kit:

```bash
README_SHOTS=1 pnpm test:e2e e2e/readme-screenshots.spec.ts
```
