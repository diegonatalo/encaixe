import Link from "next/link";
import { PublicShell } from "@/components/landing/public-shell";
import { LegalPage } from "@/components/legal-page";
import { PrintButton } from "@/components/print-button";
import { PRIVACY_EMAIL, SITE_NAME, SOURCE_URL } from "@/lib/site";

/** Data da última mudança nos textos (`AAAA-MM-DD`). */
const PRIVACY_UPDATED_AT = "2026-12-28";
const TERMS_UPDATED_AT = "2026-12-25";

const linkClass = "font-semibold text-primary underline underline-offset-2";
const listClass = "flex list-disc flex-col gap-2 pl-6";

const Contact = () => (
  <a href={`mailto:${PRIVACY_EMAIL}`} className={linkClass}>
    {PRIVACY_EMAIL}
  </a>
);

export const PrivacyPage = () => (
  <PublicShell>
    <LegalPage
      title="Privacidade"
      summary={`O ${SITE_NAME} guarda os dados de quem usa o app e dos clientes dele num banco de dados ligado à conta. Esta página diz o que é guardado, para quê, por quanto tempo, quem consegue ler e como apagar.`}
      updatedAt={PRIVACY_UPDATED_AT}
      sections={[
        {
          id: "responsavel",
          title: "Quem é o responsável",
          content: (
            <>
              <p>
                O {SITE_NAME} é mantido por Diego Natalo. Quem cadastra os clientes é o profissional ou o negócio dono
                da conta: ele é o <strong>controlador</strong> dos dados dos clientes, decide o que registrar e
                atende os pedidos deles. O {SITE_NAME} é o <strong>operador</strong> desses dados: guarda e mostra o
                que o profissional cadastra, em nome dele.
              </p>
              <p>Dos dados da própria conta (nome, e-mail, senha e acessos), o {SITE_NAME} é o controlador.</p>
            </>
          ),
        },
        {
          id: "dados-da-conta",
          title: "Dados da conta",
          content: (
            <>
              <ul className={listClass}>
                <li>
                  <strong>Nome, e-mail e senha</strong> (a senha fica só como hash, não dá para ler de volta): para entrar
                  na conta e mandar os e-mails dela. Base legal: execução do contrato. Ficam até você excluir a conta.
                </li>
                <li>
                  <strong>Endereço IP e navegador de cada login</strong>: para manter você conectado e proteger a conta.
                  Base legal: legítimo interesse (segurança). Ficam até você sair ou até a sessão vencer (30 dias sem
                  uso); a sessão vencida sai na limpeza automática, explicada abaixo.
                </li>
                <li>
                  <strong>Contagem de tentativas, com o IP</strong> (entrar, criar conta, pedir e-mail): para limitar
                  tentativas e evitar abusos. Base legal: legítimo interesse (segurança). Não fica ligada à conta. Fica
                  até 1 dia depois da última tentativa, e então sai na limpeza automática.
                </li>
                <li>
                  <strong>Contagem de e-mails enviados a cada endereço</strong>: para ninguém encher a caixa de outra
                  pessoa. No lugar do e-mail fica um código gerado a partir dele (hash SHA-256). Base legal: legítimo
                  interesse (segurança). Sai na limpeza automática, junto com a contagem de tentativas.
                </li>
                <li>
                  <strong>Contagem de gravações da conta no último minuto</strong>: para evitar abusos. Base legal:
                  legítimo interesse. Sai junto com a conta.
                </li>
                <li>
                  <strong>Links de confirmar o e-mail e de trocar a senha</strong>: para confirmar que o e-mail é seu.
                  Base legal: execução do contrato. Vencem em 24 horas (confirmação) ou 1 hora (senha) e saem na
                  limpeza automática depois disso.
                </li>
                <li>
                  <strong>Cadastro que nunca confirmou o e-mail</strong>: fica para a pessoa poder confirmar depois.
                  Base legal: execução do contrato. Fica por 7 dias, e então sai na limpeza automática.
                </li>
              </ul>
              <p>
                <strong>Limpeza automática:</strong> roda quando alguém entra no {SITE_NAME}, seja quem for, no máximo uma
                vez por hora. O que passou do prazo é apagado nela: em geral, no primeiro login de qualquer pessoa depois
                do prazo, e não no minuto em que ele termina.
              </p>
            </>
          ),
        },
        {
          id: "dados-dos-clientes",
          title: "Dados dos clientes",
          content: (
            <>
              <p>
                O profissional cadastra estes dados para organizar a agenda e os atendimentos. A base legal é dele
                (por exemplo, o contrato com o cliente e, para a saúde, o consentimento):
              </p>
              <ul className={listClass}>
                <li>
                  <strong>A ficha</strong> de cada cliente (aluno, paciente ou cliente, conforme o ramo): nome,
                  telefone, data de nascimento, datas de início e de saída, horários fixos, mensalidade, objetivos, pontos de
                  atenção, anotações e, nos ramos que usam, a ficha de saúde e o contato de emergência (dado de
                  outra pessoa, informado pelo cliente).
                </li>
                <li>
                  <strong>Presenças, faltas e pagamentos</strong> de cada cliente e, na agenda por serviço, o que foi
                  marcado: serviço, preço, dia, hora, profissional, horário fixo e como foi pago (Pix, cartão, dinheiro ou
                  clube). O app não recebe nem guarda número de cartão ou chave Pix. Com o prazo do serviço, ele mostra ao
                  profissional quem já passou da hora de voltar.
                </li>
                <li>
                  <strong>O nome de quem faz aula experimental ou vem avulso</strong>, que não tem ficha.
                </li>
                <li>
                  <strong>A fila do dia</strong>, se usada: o nome de quem chegou sem hora, o serviço, com quem quer ser
                  atendido e a hora de chegada.
                </li>
                <li>A grade de horários, os bloqueios (feriados e férias, com o motivo), os planos, o ramo e o fuso.</li>
                <li>
                  <strong>Os serviços e a equipe</strong>, se cadastrados: nome, duração, pausa, preço e prazo para voltar de cada serviço; nome,
                  dias, horário de trabalho e comissão de cada profissional.
                </li>
              </ul>
              <p>
                <strong>Por quanto tempo:</strong> a ficha, as presenças e os pagamentos ficam até o profissional
                apagar a ficha ou excluir a conta. O app não apaga uma ficha sozinho, porque guardar ou não é decisão
                do profissional; mas, na aba dos clientes, ele avisa quem está marcado como inativo e não tem
                presença nem pagamento há mais de 12 meses, com um botão para apagar. O nome de quem veio uma vez (experimental ou avulso) é
                trocado por &quot;Anônimo&quot; 90 dias depois do horário, na próxima vez que o profissional abrir o app ou
                que alguém entrar no Encaixe. A fila é apagada do mesmo jeito, a partir de dois dias depois.
              </p>
            </>
          ),
        },
        {
          id: "dados-de-saude",
          title: "Dados de saúde",
          content: (
            <>
              <p>
                Lesões e condições, cirurgias, restrições, liberação médica e, no ramo de psicologia, demanda,
                medicação e acompanhamento são <strong>dados pessoais sensíveis</strong> (LGPD, art. 5º, II). Servem
                para planejar e acompanhar os atendimentos com segurança.
              </p>
              <ul className={listClass}>
                <li>
                  <strong>Base legal:</strong> o consentimento específico do cliente (art. 11, I), que o profissional
                  colhe, por exemplo com o{" "}
                  <Link href="/termos/consentimento" className={linkClass}>
                    modelo de termo de consentimento
                  </Link>
                  . Psicólogos seguem também as regras do seu conselho sobre registro e sigilo.
                </li>
                <li>
                  <strong>Antes de preencher:</strong> a ficha tem a caixa &quot;autorizou guardar estes dados&quot;.
                  Sem ela marcada, esses campos não são gravados. O app guarda a data em que a caixa foi marcada.
                </li>
                <li>
                  <strong>Opcional e revogável:</strong> o app funciona sem esses dados. Se o cliente revogar, desmarcar
                  a caixa apaga os dados de saúde da ficha ao salvar.
                </li>
                <li>
                  <strong>Por quanto tempo:</strong> até o profissional apagar, revogar ou excluir a conta.
                </li>
                <li>
                  Nunca vão para URL, log ou estatística, e não são compartilhados com ninguém além dos operadores
                  listados abaixo.
                </li>
              </ul>
              <p>
                Os pontos de atenção e as anotações são texto livre: registre só o necessário para atender. Use uma
                senha forte e só sua, e saia da conta em aparelhos de outras pessoas.
              </p>
            </>
          ),
        },
        {
          id: "quem-consegue-ler",
          title: "Quem consegue ler",
          content: (
            <>
              <p>No app, cada conta vê apenas os próprios dados, e para entrar é preciso o e-mail e a senha dela.</p>
              <p>
                Fora do app, <strong>quem mantém o {SITE_NAME}</strong> (Diego Natalo) administra o banco e a hospedagem
                e tecnicamente consegue ler tudo o que é cadastrado, inclusive anotações e fichas de saúde. Os dados{" "}
                <strong>não têm criptografia de ponta a ponta</strong>. Se o seu trabalho exige que ninguém além de
                você possa ler, não registre essas informações aqui.
              </p>
            </>
          ),
        },
        {
          id: "cookies",
          title: "Cookies e navegador",
          content: (
            <>
              <p>
                Usamos só o cookie necessário para o app funcionar. Não usamos cookies de propaganda, de rastreamento
                nem de estatística de visitas.
              </p>
              <ul className={listClass}>
                <li>
                  <code>better-auth.session_token</code>: mantém você conectado. Dura até você sair ou até 30 dias sem
                  uso. Os scripts da página não leem esse cookie, e ele só vai para este site.
                </li>
              </ul>
              <p>No armazenamento do navegador fica só a escolha de tema claro ou escuro.</p>
            </>
          ),
        },
        {
          id: "terceiros",
          title: "Com quem compartilhamos",
          content: (
            <>
              <ul className={listClass}>
                <li>
                  A <strong>Vercel</strong> (Vercel Inc., Estados Unidos), a hospedagem do site, que registra dados técnicos de acesso
                  (IP, navegador e a página pedida, inclusive os links dos e-mails) para entregar as páginas e evitar
                  abusos. O servidor que lê e grava os dados fica em <strong>São Paulo</strong>, mas a empresa e parte
                  dos registros ficam nos Estados Unidos (transferência internacional, LGPD, art. 33).
                </li>
                <li>
                  O <strong>Neon</strong> (Neon Inc., Estados Unidos), onde fica o banco de dados com a conta e os dados do app, inclusive os de
                  saúde. O banco fica na região de <strong>São Paulo</strong>, mas a empresa fica nos Estados Unidos e
                  pode tratar dados fora do Brasil, por exemplo em suporte e manutenção (transferência internacional,
                  art. 33). O Neon guarda um histórico de recuperação do banco por até 6 horas.
                </li>
                <li>
                  O <strong>Resend</strong> (Estados Unidos), que entrega os e-mails da conta: o link para confirmar o
                  e-mail, o link para trocar a senha e o aviso de que o endereço já tem conta, quando alguém tenta
                  criar outra com ele. Ele recebe só o seu <strong>e-mail</strong> e o conteúdo
                  dessas mensagens, sem nenhum dado de cliente (transferência internacional, art. 33). O {SITE_NAME}{" "}
                  não manda propaganda nem newsletter.
                </li>
              </ul>
              <p>
                O botão de WhatsApp na ficha só abre o WhatsApp com o número do cliente; nada é enviado sem você mandar.
              </p>
            </>
          ),
        },
        {
          id: "seus-direitos",
          title: "Seus direitos",
          content: (
            <>
              <p>
                Pela LGPD (art. 18), você pode pedir para confirmar, ver, corrigir, levar ou apagar seus dados, e
                revogar um consentimento. No próprio app, na aba Conta:
              </p>
              <ul className={listClass}>
                <li>
                  <strong>Mudar o nome</strong> corrige o nome da conta.
                </li>
                <li>
                  <strong>Baixar meus dados</strong> baixa um arquivo com os dados do app e da conta: nome,
                  e-mail, configurações, horários, planos, fichas, agenda, datas bloqueadas, pagamentos, serviços e equipe. Os dados de
                  acesso (IP e navegador de cada login) não vão nele: peça pelo e-mail abaixo.
                </li>
                <li>
                  <strong>Excluir conta</strong> apaga na hora a conta, as sessões, os links de e-mail e todos os dados
                  do app, sem como recuperar. As cópias do histórico de recuperação do Neon somem sozinhas em até 6
                  horas, e o registro de envio dos e-mails no Resend some no prazo dele.
                </li>
              </ul>
              <p>
                Para trocar o e-mail da conta ou para o que o app não faz sozinho, escreva para <Contact />; respondemos
                em até 15 dias.
              </p>
              <p>
                <strong>Clientes do profissional:</strong> peça a quem atende você, que é o responsável pela sua ficha.
                Na ficha, &quot;Baixar ficha&quot; gera uma cópia em texto para entregar a você; o profissional também
                corrige ou apaga a ficha e desmarca o consentimento de saúde. Se não conseguir falar com ele, escreva
                para <Contact />.
              </p>
            </>
          ),
        },
        {
          id: "mudancas",
          title: "Mudanças",
          content: <p>Quando esta página mudar, a data no topo muda junto.</p>,
        },
      ]}
    />
  </PublicShell>
);

export const TermsPage = () => (
  <PublicShell>
    <LegalPage
      title="Termos de uso"
      summary={`As regras para usar o ${SITE_NAME}. Ao usar o app, você concorda com elas.`}
      updatedAt={TERMS_UPDATED_AT}
      sections={[
        {
          id: "o-que-e",
          title: `O que é o ${SITE_NAME}`,
          content: (
            <p>
              Um app gratuito de agenda e fichas para quem atende com hora marcada (estúdios, personal, professores particulares, psicólogos, barbearias, manicures e salões de beleza), mantido por Diego Natalo como
              projeto pessoal. O código é aberto, no{" "}
              <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer" className={linkClass}>
                GitHub
              </a>
              .
            </p>
          ),
        },
        {
          id: "responsabilidade",
          title: "Os dados dos clientes são responsabilidade de quem usa o app",
          content: (
            <p>
              Quem usa o app é quem cadastra e usa os dados dos clientes, inclusive os de saúde. Cabe a essa pessoa
              ou negócio informar os clientes, obter o consentimento quando a lei exigir (veja o{" "}
              <Link href="/termos/consentimento" className={linkClass}>
                modelo de termo
              </Link>
              ), manter a senha da conta em segredo e atender os pedidos dos clientes sobre os próprios dados.
            </p>
          ),
        },
        {
          id: "nao-e-orientacao",
          title: "Não é prontuário nem orientação de saúde",
          content: (
            <p>
              A ficha é um registro de apoio para os atendimentos. Ela não substitui avaliação médica nem
              fisioterapêutica, nem é prontuário.
            </p>
          ),
        },
        {
          id: "seus-dados",
          title: "Exclusão da conta",
          content: (
            <p>
              Os dados ficam na sua conta. Excluir a conta apaga todos eles do app na hora, sem como recuperar; as
              cópias do histórico de recuperação do banco (Neon) somem sozinhas em até 6 horas. Detalhes em{" "}
              <Link href="/privacidade" className={linkClass}>
                Privacidade
              </Link>
              .
            </p>
          ),
        },
        {
          id: "disponibilidade",
          title: "Disponibilidade",
          content: (
            <p>
              O {SITE_NAME} é oferecido &quot;como está&quot;, sem garantia de que vai funcionar sempre ou sem
              erros. Ele pode mudar ou sair do ar.
            </p>
          ),
        },
        {
          id: "contato",
          title: "Contato",
          content: (
            <p>
              <Contact />
            </p>
          ),
        },
      ]}
    />
  </PublicShell>
);

const Blank = ({ label }: { label: string }) => (
  <p className="flex flex-wrap items-end gap-2">
    <span>{label}</span>
    <span className="min-w-48 flex-1 border-b border-current" aria-hidden="true" />
  </p>
);

/** Modelo de termo de consentimento do cliente, para o profissional imprimir e colher a assinatura. */
export const ConsentPage = () => (
  <PublicShell>
    <main id="conteudo" className="mx-auto w-full max-w-3xl flex-1 px-6 py-16 print:py-0">
      <div className="mb-8 flex flex-col gap-3 rounded-xl bg-warn-soft p-4 text-sm text-warn-soft-fg print:hidden">
        <p>
          <strong>Modelo para imprimir.</strong> Ele é um ponto de partida e não substitui orientação jurídica:
          revise com um advogado antes de usar e ajuste a lista de dados ao seu ramo. Preencha o seu nome (ou o do
          negócio) e o prazo de guarda.
        </p>
        <div>
          <PrintButton />
        </div>
      </div>

      <h1 className="font-display text-2xl font-semibold">Termo de consentimento para tratamento de dados de saúde</h1>

      <div className="mt-6 flex flex-col gap-4 leading-7 wrap-anywhere">
        <Blank label="Eu," />
        <Blank label="CPF" />
        <p>
          autorizo ______________________________________ (nome e CNPJ/CPF do profissional ou do negócio) a registrar e usar os dados
          abaixo <strong>somente</strong> para planejar e acompanhar os meus atendimentos com segurança:
        </p>
        <ul className="list-disc pl-6">
          <li>nome, telefone e data de nascimento;</li>
          <li>lesões, condições de saúde, cirurgias e restrições de movimento que eu informar;</li>
          <li>se tenho liberação médica para a prática;</li>
          <li>nome e telefone de um contato de emergência;</li>
          <li>objetivos, pontos de atenção e a evolução ao longo dos atendimentos.</li>
        </ul>
        <p>Fui informado(a) de que:</p>
        <ol className="list-decimal pl-6">
          <li>
            os dados ficam no sistema {SITE_NAME}, na conta do profissional, protegida por senha, e são processados
            também pelos serviços que hospedam o sistema;
          </li>
          <li>
            além de quem me atende, quem mantém o sistema {SITE_NAME} consegue tecnicamente ler esses dados, que não
            têm criptografia de ponta a ponta;
          </li>
          <li>
            os dados ficam e são processados em São Paulo, mas{" "}
            <strong>os serviços que hospedam o sistema são estrangeiros e podem tratar os dados fora do Brasil</strong>,
            e eu concordo com essa transferência;
          </li>
          <li>
            posso pedir a qualquer momento para ver, corrigir ou apagar os meus dados e revogar esta autorização,
            falando com quem me atende;
          </li>
          <li>os dados serão apagados quando eu deixar de ser atendido(a), em até ____ meses depois do último atendimento.</li>
        </ol>
        <Blank label="Local e data:" />
        <Blank label="Assinatura:" />
        <Blank label="Se menor de idade, assinatura do responsável:" />
      </div>
    </main>
  </PublicShell>
);
