<!-- Arquivo gerado pelo readme-kit. Não edite aqui: altere docs/readme/ e rode "readme-kit build". -->
<div align="center">

<img src="docs/assets/banner.svg" alt="Encaixe: A agenda de quem atende com hora marcada, do pilates ao salão de beleza. Stack: Next.js 16, React 19, TypeScript 6, Tailwind CSS 4" width="100%" />

<a href="https://dn-encaixe.vercel.app"><img src="docs/assets/btn-demo.svg" alt="Abrir o app ↗" height="46" /></a>

[![CI](https://github.com/diegonatalo/encaixe/actions/workflows/ci.yml/badge.svg)](https://github.com/diegonatalo/encaixe/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js_16-000000?style=flat-square&logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232a?style=flat-square&logo=react&logoColor=61dafb)
![TypeScript](https://img.shields.io/badge/TypeScript_6-3178c6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white)
![Dados](https://img.shields.io/badge/dados-na_sua_conta-9fe02e?style=flat-square)
![Licença](https://img.shields.io/badge/licen%C3%A7a-MIT-16a34a?style=flat-square)

<a href="#demonstração">Demonstração</a> · <a href="#como-funciona">Como funciona</a> · <a href="#rodando-localmente">Rodando localmente</a> · <a href="#próximos-passos">Próximos passos</a>

<br />

<img src="docs/assets/shot-01.svg" alt="Agenda do dia com os horários, as vagas livres e a presença de cada aluno" width="100%" />
<br />
<sub>Agenda do dia: vagas por horário, pontos de atenção e presença com um toque.</sub>

</div>

## Sobre

Encaixe é um sistema de agendamento para quem atende com hora marcada e tem clientes que voltam toda semana: estúdio de pilates, personal com academia particular, professor particular (idiomas, música, reforço), psicólogo, barbearia, manicure e salão de beleza. Cada conta escolhe o seu ramo, e o app passa a falar em alunos, pacientes ou clientes, com os campos de ficha que fazem sentido para aquele negócio.

Há duas agendas: a grade semanal, com vagas por horário, e a agenda por serviço (barbearia, manicure e salão), em que cada atendimento dura o que o serviço dura e cada profissional tem o seu dia, com recebimento por atendimento, comissão e clube mensal. Na grade, quem atende define a duração e as vagas de cada horário e controla a agenda, a presença, as reposições, os atendimentos avulsos e a mensalidade.

Os clientes não acessam o sistema. Cada conta tem os próprios dados, num banco Postgres.

**Stack:** Next.js 16 · React 19 · TypeScript 6 · Tailwind CSS 4 · Better Auth · Drizzle ORM · Neon Postgres · Resend · ESLint 9 · Vitest 5

## Destaques

- **Vocabulário por ramo.** Cada conta escolhe o seu ramo, e os nomes, a ficha e as sugestões de duração, intervalo e vagas mudam junto.
- **Sem disputa pela última vaga.** O servidor confere vagas e créditos de novo ao salvar: dois aparelhos não ocupam a mesma última vaga.
- **Validação e limites no servidor.** O que chega às Server Actions passa por zod, e cada conta tem limite de registros e de gravações por minuto.
- **Fuso do estúdio.** O dia de hoje segue o fuso escolhido nas configurações, entre os quatro do Brasil, e não o do aparelho.
- **E2E com acessibilidade.** Playwright percorre os fluxos com uma conta nova por teste e roda o axe (WCAG 2.1 A e AA) nos temas claro e escuro.

## Funcionalidades

- **Agenda por horário.** Grade semanal com vagas e duração definidas por você, e encaixe de reposição ou avulso.
- **Agenda por serviço.** O dia de cada profissional com o tempo livre, a fila, a pausa da cor para encaixar alguém e o aviso de quem já devia ter voltado.
- **Caixa, comissão e clube.** O que entrou no dia e no mês, a parte de cada profissional e o clube mensal com atendimentos incluídos.
- **Ficha por ramo.** Aluno, paciente ou cliente: nomes e campos da ficha mudam conforme o seu negócio.
- **Reposição.** Cada desmarcação vira crédito, sem expiração.
- **Mensalidade.** Indicador de pago ou pendente por mês.
- **Conta.** E-mail e senha, com confirmação e troca de senha por link no e-mail, e os dados no Postgres, iguais no computador e no celular.
- **Privacidade.** Saúde só com o consentimento marcado, cópia da ficha e de todos os dados, aviso de inativos e nomes de avulsos anonimizados.
- **Tema claro e escuro.** Segue o sistema ou a sua escolha, sem piscar ao abrir.

## Demonstração

<div align="center">

<sub>Prints no tema claro, com um estúdio de pilates fictício. Nos outros ramos mudam os nomes e a ficha.</sub>

<img src="docs/assets/shot-02.svg" alt="Lista de alunos com horários fixos, plano e situação da mensalidade" width="100%" />
<br />
<sub>Alunos com horários fixos, plano e mensalidade paga ou pendente no mês.</sub>

<br />

<img src="docs/assets/shot-03.svg" alt="Grade semanal com a ocupação de cada horário" width="100%" />
<br />
<sub>Grade da semana com a ocupação de cada horário e as datas bloqueadas.</sub>

<br />

<img src="docs/assets/shot-04.svg" alt="Agenda e lista de alunos no celular" width="100%" />
<br />
<sub>No celular, com a barra de navegação embaixo.</sub>

</div>

## Como funciona

| Conceito | Regra |
|---|---|
| **Ramo** | Cada conta escolhe um. Ele muda os nomes, a ficha e a sugestão de duração, intervalo e vagas. |
| **Horário** | Dia da semana e hora de início; duração e vagas definidas pela conta; sem sobreposição. O servidor confere as vagas e os créditos de novo ao salvar: dois aparelhos não ocupam a mesma última vaga. Um aluno fixo novo (ou que volta de inativo) também não entra num horário lotado nem numa aula futura que uma reposição ou um avulso já completou; a ficha diz qual é a data, e começar depois dela resolve. Excluir um horário apaga só as aulas que ainda não aconteceram, e a confirmação diz quem avisar: as reposições marcadas nele devolvem o crédito, e a aula desmarcada fica se o crédito dela já foi usado. |
| **Agenda por serviço** | É a das contas novas de barbearia, manicure e salão; as que já existiam continuam na grade. O tipo de agenda só muda enquanto a conta está vazia. Cada serviço tem duração e preço, e cada profissional tem dias, expediente e pausa. O dia mostra o tempo livre de cada um e quais serviços cabem nele. O servidor recusa dois atendimentos do mesmo profissional na mesma hora, mesmo vindos de dois aparelhos. Se a hora escolhida passar com o formulário aberto, vale o próximo começo do mesmo profissional; se ele não tiver mais espaço, o app pede outra escolha. O atendimento guarda o nome, a duração e o preço do serviço no dia em que foi marcado. |
| **Cliente fixo** | Na agenda por serviço, é uma regra ("toda sexta às 10:40 com Caio"), e não uma lista de atendimentos gravados: o dia só vira registro com presença, falta ou "desmarcar só neste dia". Encerrar, na agenda ou na ficha (também de quem está inativo), libera as próximas semanas e mantém as presenças e faltas. Um serviço ou profissional em uso não é excluído, e o aviso diz em que ficha encerrar. |
| **Pausa no serviço** | No salão, um serviço pode ter uma pausa no meio (a cor agindo): começa alguns minutos depois do início e já conta na duração. Durante ela o profissional aparece livre, e outra pessoa pode ser marcada. O servidor confere só as partes de fato ocupadas. O atendimento e o horário fixo guardam a pausa do dia em que foram marcados. |
| **Retorno** | Na barbearia, na manicure e no salão, cada serviço pode ter um prazo para voltar, em dias. Quem passou dele sem nada marcado nem horário fixo aparece em Clientes, com o atalho do WhatsApp. Vale o atendimento mais recente entre os serviços com prazo; o que passou sem presença marcada conta como feito, e a falta não. |
| **Fila** | Na barbearia, quem chega sem hora entra na fila do dia. A espera sai dos espaços livres da agenda, na ordem de chegada: o lugar previsto para quem está na frente já conta como ocupado. Encaixar cria o atendimento com o mesmo id da fila, então dois aparelhos não encaixam a mesma pessoa duas vezes. A fila antiga é apagada sozinha. |
| **Caixa e comissão** | Cada atendimento é recebido em Pix, cartão, dinheiro ou pelo clube. O caixa soma o dia ou o mês pela data em que o dinheiro entrou, com as mensalidades. O percentual do profissional fica gravado no recebimento: mudar a comissão não muda o passado. |
| **Clube** | Um plano mensal que inclui alguns atendimentos de um serviço. O dinheiro entra uma vez, na mensalidade; cada uso vale, para a comissão, a mensalidade dividida pelos atendimentos incluídos. O que não foi usado no mês não acumula, e o servidor confere o limite: dois aparelhos não usam o mesmo último atendimento. |
| **Fuso** | O dia de hoje (agenda, mensalidade em atraso, data das anotações) segue o fuso do estúdio, escolhido nas configurações entre os quatro do Brasil, e não o do aparelho. O padrão é o horário de Brasília. |
| **Atendimento** | Um horário em uma data, com a presença de cada pessoa. É a aula, o treino ou a sessão, conforme o ramo. Só a presença marcada (veio, faltou ou desmarcou) fica no histórico: numa semana passada, quem ficou sem marcar aparece conforme a ficha de hoje, e some se trocou de horário ou ficou inativo. A agenda avisa isso nas datas que já passaram. |
| **Reposição** | Desmarcar gera 1 crédito, sem expiração; encaixar em uma vaga livre consome 1; cancelar a reposição devolve. Trocar o horário fixo na ficha tira o crédito das aulas futuras que a pessoa tinha desmarcado no horário antigo, se ainda não usou. Desfazer o "Desmarcou" só vale se a vaga e o crédito daquela aula ainda estiverem livres. |
| **Avulso** | Vaga livre para quem ainda não tem ficha, só com o nome: aula ou treino experimental, primeira sessão ou cliente avulso. |
| **Bloqueio** | Feriados e férias bloqueiam os horários e não geram crédito. As reposições já marcadas nesses dias são canceladas e devolvem o crédito, e quem já tinha desmarcado uma aula futura neles perde o crédito dela, se ainda não usou. Quem vem uma vez e estava marcado aparece no aviso, para remarcar. O motivo é opcional. |
| **Mensalidade** | Cobra-se quem tem valor definido e estava ativo no dia do vencimento, a partir do mês em que começou. Ao inativar, a ficha guarda a data de saída: o que venceu até ela continua em aberto, e os meses parados não são cobrados na volta. Quem começa ou volta depois do dia de vencer tem até o fim daquele mês, e quem sai antes desse prazo não deve o mês. Uma ficha nova com início antigo deve os meses que já passaram, e a tela diz quais antes de salvar. Cada mês fica pago, pendente ou atrasado (depois do vencimento); dia 31 em mês curto vence no último dia. O valor é o do plano ou um valor combinado na ficha; marcar como pago grava o valor e a data, que já vêm preenchidos com a mensalidade e o dia de hoje e podem ser mudados. Os valores têm no máximo duas casas. Um reajuste não muda os meses já pagos, mas vale para os que ainda estão em aberto: a ficha e o plano dizem quais, antes de salvar. Desfazer um pagamento pede confirmação. Todo pagamento gravado num mês conta como recebido nele, mesmo que a pessoa fique inativa ou perca a mensalidade depois. |
| **Limites da conta** | Até 1.000 fichas, 700 horários, 100 planos, 200 serviços, 50 profissionais, 1.000 clientes fixos e 100 pessoas na fila na agenda por serviço, 500 bloqueios e, por ano, 20.000 presenças, 20.000 atendimentos por serviço e 12.000 mensalidades. Editar e excluir sempre funcionam; só um registro novo além do limite é recusado, com aviso na tela. Também até 120 gravações por minuto por conta (cada clique que muda algo é uma), contadas no banco; acima disso a alteração espera na fila e é enviada de novo, com aviso. |
| **Salvamento** | Cada mudança aparece na hora e vai ao banco em segundo plano, uma por vez e na ordem. Se a conexão falhar, ela fica na fila (só na memória da aba) e é enviada de novo sozinha, quando a rede volta ou pelo botão "Tentar de novo"; fechar a aba antes disso, ou com uma ficha pela metade, pede confirmação. O que está digitado num formulário continua lá ao passar pelas outras abas do app, só na memória, até salvar ou sair sem salvar. Se a sessão terminar, a tela avisa e guarda a mudança até a pessoa entrar de novo. Uma mudança que conflita com a de outro aparelho é recusada com aviso. |
| **Vários aparelhos** | Ao voltar para a aba, o app busca o que os outros aparelhos gravaram (no máximo a cada 10 segundos), menos com uma ficha aberta ou algo ainda por salvar. |

## Rodando localmente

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

<details>
<summary>Ver as 6 variáveis</summary>

| Variável | Descrição | Se não definir |
|---|---|---|
| `DATABASE_URL` | URL do Postgres (Neon), com pooler. Em desenvolvimento, use uma branch `dev`, nunca a de produção, num banco com nome terminado em `_dev` (senão o `pnpm dev`, o E2E e as migrações param). | O app não abre |
| `DATABASE_URL_UNPOOLED` | URL sem pooler, usada pelas migrações. | As migrações usam a `DATABASE_URL` |
| `BETTER_AUTH_SECRET` | Segredo que assina os cookies de sessão. Gere com `openssl rand -base64 32`, um por ambiente. | Em produção, o login e o app dão erro |
| `BETTER_AUTH_URL` | Endereço do site em desenvolvimento e nos testes, sem barra no final. Na Vercel não precisa: vale o `SITE_URL`. | Better Auth deduz pela requisição e avisa no log |
| `RESEND_API_KEY` | Chave do [Resend](https://resend.com) (permissão "Sending access"), para os e-mails de confirmação e de troca de senha, enviados por `nao-responda@mail.diegonatalo.dev`. | Em desenvolvimento, o e-mail (com o link) aparece no terminal do `pnpm dev`; na Vercel, o cadastro e o "esqueci minha senha" dão erro |
| `NEXT_PUBLIC_SITE_URL` | URL pública do site, usada nas tags Open Graph, no `robots.txt` e no `sitemap.xml`. Sem barra no final. | Usa `https://dn-encaixe.vercel.app` |

</details>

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

## Estrutura

<details>
<summary>Ver a árvore de pastas</summary>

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

</details>

## Deploy

Na Vercel, com o banco Postgres do Neon ligado pela integração da Vercel (ela cria a `DATABASE_URL` e a `DATABASE_URL_UNPOOLED`).

- Defina `BETTER_AUTH_SECRET` em Settings > Environment Variables, com um valor só da produção.
- Defina `RESEND_API_KEY` (só em Production), para os e-mails de confirmação e de troca de senha. A chave tem permissão "Sending access" no domínio `mail.diegonatalo.dev`, uma por projeto.
- O script `vercel-build` aplica as migrações pendentes (`drizzle-kit migrate`) antes do build. A Vercel só publica a `main` (`vercel.json`).
- As funções rodam em São Paulo (`gru1`), junto do banco: é escolhido em Settings > Functions > Function Regions, na Vercel, e vale a partir do deploy seguinte. Se mudar, atualize a política de privacidade.
- `NEXT_PUBLIC_SITE_URL` é opcional e define o endereço usado em metadados e no sitemap; sem ela vale `https://dn-encaixe.vercel.app`.
- A página inicial, as páginas legais e o termo de consentimento podem aparecer na busca e estão no `sitemap.xml`. O app logado (`/app`) e as telas da conta (entrar, criar conta, senha e confirmação) pedem `noindex`; o `robots.txt` também bloqueia `/app` e a API.

## App desktop

Uma janela em [Tauri 2](https://tauri.app) para Windows, macOS e Linux, que abre o site publicado. A conta e os dados são os mesmos do navegador, e ela precisa de internet. Os instaladores estão na [última versão publicada](https://github.com/diegonatalo/encaixe/releases/latest).

- **Sem conexão:** mostra uma tela própria com "Tentar de novo", e reconecta sozinha quando a rede volta.
- **Links de fora:** WhatsApp, e-mail e outros sites abrem no navegador.
- **Ao fechar:** com uma ficha pela metade ou algo ainda por salvar, a janela pergunta antes, como a aba do navegador. No macOS ela ainda fecha sem perguntar.
- **Arquivos exportados:** vão para a pasta Downloads, sem substituir os que já existem.
- **Segurança:** o site não recebe acesso ao computador. A única exceção é a impressão no macOS, que só funciona pelo Tauri.

O `desktop.yml` gera os instaladores nas PRs que mexem no app desktop. Uma tag `desktop-v1.0.0` cria um rascunho de release com eles. Os instaladores não têm assinatura paga: o macOS e o Windows podem mostrar um aviso ao abrir.

Para gerar na sua máquina, instale o [Rust](https://rustup.rs) e as [dependências do Tauri](https://tauri.app/start/prerequisites/).

## Próximos passos

- [ ] Domínio próprio (opcional): o app já está no ar em <https://dn-encaixe.vercel.app>, o endereço padrão de `lib/site.ts`

## Créditos e licença

- Fotos da landing de [Ahmet Kurt](https://unsplash.com/photos/0xn-8kRWOhE), [maxhome fitness](https://unsplash.com/photos/wSUlQl8HPYc), [ThisisEngineering](https://unsplash.com/photos/h6gCRTCxM7o), Vitaly Gariev ([música](https://unsplash.com/photos/S-vWVfbGr28) e [psicologia](https://unsplash.com/photos/RqR2pnTpmHA)) e [Obi](https://unsplash.com/photos/-sRVfY0f2d8), sob a [Licença do Unsplash](https://unsplash.com/license). Elas não entram na licença MIT do código.
- Títulos da landing em [Bricolage Grotesque](https://fonts.google.com/specimen/Bricolage+Grotesque), carregada com `next/font`.
- Distribuído sob a licença **MIT**. Veja o arquivo [LICENSE](LICENSE).

<br />

<div align="center">
<sub>Feito com 💚 para quem cuida do horário dos outros<br />
© 2026 Diego Natalo · <a href="https://diegonatalo.dev">Portfólio</a> · <a href="https://www.linkedin.com/in/diegonatalo/">LinkedIn</a> · <a href="https://github.com/diegonatalo">GitHub</a></sub>
</div>
