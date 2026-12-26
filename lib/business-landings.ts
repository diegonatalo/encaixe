/** Textos das landings por ramo (`/para/...`). As seções ficam em `components/landing/`. */

import { FAQ, STEPS, type Faq, type Feature, type Screenshot, type Step } from "@/lib/landing";
import { BUSINESS_SLUGS } from "@/lib/site";
import type { BusinessType } from "@/types/pilates";

export type BusinessLanding = {
  /** Para quem é, no plural: "Agenda para barbearias". */
  who: string;
  headline: [string, string];
  subtitle: string;
  featuresTitle: string;
  /** Só o que o app já faz naquele ramo. */
  features: Feature[];
  steps: Step[];
  faq: Faq[];
  screenshot: Screenshot;
};

const shot = (type: BusinessType, what: string): Screenshot => ({
  light: `/landing/ramos/${BUSINESS_SLUGS[type]}-claro.webp`,
  dark: `/landing/ramos/${BUSINESS_SLUGS[type]}-escuro.webp`,
  alt: `${what} (dados fictícios).`,
});

const byQuestion = (question: string): Faq => {
  const found = FAQ.find((item) => item.question === question);
  if (!found) throw new Error(`Pergunta sem resposta na landing: ${question}`);
  return found;
};

const FREE = byQuestion("É grátis?");
const WHERE = byQuestion("Onde ficam os dados dos clientes?");
const CONSENT = byQuestion("Preciso pedir autorização aos clientes?");

const SERVICE_STEPS: Step[] = [
  {
    title: "Cadastre os serviços",
    text: "Cada um com a sua duração e o seu preço, do mais rápido ao mais demorado.",
  },
  {
    title: "Diga quem atende",
    text: "Os dias, o expediente e a pausa de cada profissional, mesmo que seja só você.",
  },
  {
    title: "Marque onde couber",
    text: "A agenda mostra o tempo livre do dia e quais serviços cabem em cada espaço.",
  },
];

const SELF_BOOKING: Faq = {
  question: "O cliente marca sozinho?",
  answer: "Ainda não. Quem marca é você, e o cliente não precisa criar conta nem instalar nada.",
};

export const BUSINESS_LANDINGS: Record<BusinessType, BusinessLanding> = {
  pilates: {
    who: "estúdios de pilates",
    headline: ["A turma cheia,", "sem planilha."],
    subtitle:
      "Vagas por horário, reposição de aula e a ficha de saúde de cada aluno, no computador ou no celular ao lado do reformer.",
    featuresTitle: "Feito para turma pequena",
    features: [
      { icon: "calendar", title: "Vagas por horário", text: "Você define quantos alunos cabem em cada aula e vê na hora onde ainda tem lugar." },
      { icon: "users", title: "Reposição sem confusão", text: "Quem desmarca ganha um crédito, e ele só é usado quando a pessoa entra numa vaga livre." },
      { icon: "health", title: "Ficha de saúde", text: "Lesões, cirurgias e restrições de movimento, com o registro do consentimento do aluno." },
      { icon: "block", title: "Atenção na hora da aula", text: "O que cada aluno deve evitar aparece em destaque na agenda, antes de a aula começar." },
      { icon: "money", title: "Planos e mensalidades", text: "Planos por aulas na semana e o pagamento do mês de cada aluno: pago, pendente ou atrasado." },
      { icon: "devices", title: "Aula experimental", text: "Encaixe quem quer conhecer o estúdio numa vaga livre, só com o nome." },
    ],
    steps: STEPS,
    faq: [
      FREE,
      { question: "Serve para aula individual?", answer: "Serve. Com uma vaga por horário, a agenda mostra só se ele está livre ou ocupado." },
      CONSENT,
      WHERE,
    ],
    screenshot: shot("pilates", "Agenda de um estúdio de pilates, com os alunos de cada horário"),
  },
  personal: {
    who: "personal trainers",
    headline: ["Um treino atrás do outro,", "sem se perder."],
    subtitle:
      "Horário fixo de cada aluno, treinos em dupla quando couber e o histórico de evolução, para quem atende na própria academia.",
    featuresTitle: "Do primeiro treino à evolução",
    features: [
      { icon: "calendar", title: "Individual ou em dupla", text: "Defina a duração do treino e quantas pessoas cabem em cada horário." },
      { icon: "health", title: "Ficha de saúde", text: "Lesões, cirurgias e limitações, com o registro do consentimento do aluno." },
      { icon: "users", title: "Evolução com data", text: "Anote o progresso de cada aluno e volte às notas quando for ajustar o treino." },
      { icon: "block", title: "O que evitar", text: "Os exercícios com desconforto aparecem em destaque na agenda, no horário do aluno." },
      { icon: "money", title: "Mensalidade em dia", text: "O valor do plano ou um valor combinado, com o que está pago e o que atrasou." },
      { icon: "devices", title: "Treino experimental", text: "Encaixe quem quer conhecer o seu trabalho num horário livre, só com o nome." },
    ],
    steps: STEPS,
    faq: [
      FREE,
      { question: "Dá para montar a ficha de treino?", answer: "Ainda não há séries e cargas em campos próprios. Dá para registrar o que foi feito nas notas de evolução, com data." },
      CONSENT,
      WHERE,
    ],
    screenshot: shot("personal", "Agenda de um personal trainer, com o aluno de cada horário"),
  },
  tutor: {
    who: "professores particulares",
    headline: ["Você ensina,", "a agenda decora."],
    subtitle:
      "Idiomas, música ou reforço: cada aluno no seu horário da semana, com o que ele precisa reforçar e o contato do responsável.",
    featuresTitle: "Menos recado perdido, mais aula",
    features: [
      { icon: "calendar", title: "Horário fixo na semana", text: "Monte a grade uma vez, com a duração da aula e o intervalo entre elas." },
      { icon: "users", title: "Reposição de aula", text: "Quem desmarca ganha um crédito para usar em outro horário livre." },
      { icon: "health", title: "O que reforçar", text: "As dificuldades e os objetivos de cada aluno ficam na ficha, e o principal aparece na agenda." },
      { icon: "devices", title: "Contato do responsável", text: "Fica na ficha do aluno, para achar na hora em que precisar falar com a família." },
      { icon: "money", title: "Mensalidade em dia", text: "O valor de cada aluno e o que já foi pago no mês." },
      { icon: "block", title: "Férias e feriados", text: "Bloqueie o período inteiro, e as aulas desses dias saem da agenda." },
    ],
    steps: STEPS,
    faq: [
      FREE,
      { question: "Serve para aula on-line?", answer: "Serve para organizar os horários. A chamada de vídeo continua no aplicativo que você já usa." },
      { question: "Dá para dar aula em grupo?", answer: "Dá. Você define quantos alunos cabem em cada horário." },
      WHERE,
    ],
    screenshot: shot("tutor", "Agenda de uma professora particular, com o aluno de cada horário"),
  },
  psychology: {
    who: "psicólogos",
    headline: ["A sessão termina,", "a anotação fica."],
    subtitle:
      "Sessões com horário fixo e intervalo entre elas, a demanda inicial e as suas anotações com data na ficha de cada paciente.",
    featuresTitle: "Organizado com discrição",
    features: [
      { icon: "calendar", title: "Intervalo entre sessões", text: "O app sugere 50 minutos de sessão e 10 de intervalo, e você muda se trabalha de outro jeito." },
      { icon: "users", title: "Anotações com data", text: "O registro de cada encontro fica na ficha do paciente, em ordem." },
      { icon: "health", title: "Demanda inicial", text: "O motivo da procura, a medicação em uso e o acompanhamento médico, com o consentimento registrado." },
      { icon: "devices", title: "Primeira sessão", text: "Marque quem ainda não tem ficha só com o nome, num horário livre." },
      { icon: "money", title: "Pagamento do mês", text: "O valor combinado com cada paciente e o que já foi pago." },
      { icon: "block", title: "Férias e feriados", text: "Bloqueie os dias em que não atende, e a agenda já mostra o dia fechado." },
    ],
    steps: STEPS,
    faq: [
      FREE,
      {
        question: "Substitui o prontuário?",
        answer:
          "Não. O Encaixe organiza a agenda e guarda as suas anotações, mas não foi feito para cumprir as regras do seu conselho sobre registro documental e prontuário.",
      },
      CONSENT,
      WHERE,
    ],
    screenshot: shot("psychology", "Agenda de um psicólogo, com o paciente de cada horário"),
  },
  barber: {
    who: "barbearias",
    headline: ["Cadeira vazia", "aparece na agenda."],
    subtitle:
      "Corte, barba ou os dois, cada um com o seu tempo. Você vê o dia de cada barbeiro e o que ainda cabe nele.",
    featuresTitle: "Da fila ao caixa",
    features: [
      { icon: "calendar", title: "O que cabe em cada espaço", text: "O tempo livre de cada barbeiro fica à vista, com os serviços que cabem nele." },
      { icon: "users", title: "Fila de quem chega sem hora", text: "Veja a espera estimada de cada um e encaixe no primeiro espaço que couber." },
      { icon: "devices", title: "Cliente de toda semana", text: "Toda sexta às 10:40 com o mesmo barbeiro: marque uma vez e o horário se repete." },
      { icon: "money", title: "Caixa e comissão", text: "O que entrou no dia e no mês, em Pix, cartão ou dinheiro, e a parte de cada barbeiro." },
      { icon: "block", title: "Clube mensal", text: "Um plano com atendimentos incluídos e a conta de quantos já foram usados no mês." },
      { icon: "health", title: "Hora de voltar", text: "Dê um prazo ao serviço, e o app mostra quem já devia ter voltado." },
    ],
    steps: SERVICE_STEPS,
    faq: [FREE, SELF_BOOKING, { question: "Trabalho sozinho. Serve?", answer: "Serve. Cadastre só você como profissional, e a agenda mostra uma coluna só." }, WHERE],
    screenshot: shot("barber", "Agenda de uma barbearia, com uma coluna por barbeiro e o tempo livre de cada um"),
  },
  manicure: {
    who: "manicures",
    headline: ["Unha feita,", "retorno lembrado."],
    subtitle:
      "Esmaltação, alongamento ou manutenção, cada um com o seu tempo. O app mostra quem já passou da hora de voltar.",
    featuresTitle: "Para a cliente voltar no tempo certo",
    features: [
      { icon: "health", title: "Hora de voltar", text: "Defina o prazo da manutenção e veja quem passou dele sem nada marcado." },
      { icon: "devices", title: "Chame no WhatsApp", text: "Com o telefone na ficha, a conversa abre com um toque. A mensagem é você quem escreve." },
      { icon: "calendar", title: "Cada serviço no seu tempo", text: "A agenda mostra o tempo livre do dia e o que cabe em cada espaço." },
      { icon: "users", title: "Preferências na ficha", text: "Técnica, formato e cor de cada cliente aparecem quando você abre o atendimento." },
      { icon: "money", title: "Caixa do dia", text: "O que entrou em Pix, cartão ou dinheiro, no dia e no mês." },
      { icon: "block", title: "Plano mensal", text: "Um valor por mês com atendimentos incluídos e a conta de quantos já foram usados." },
    ],
    steps: SERVICE_STEPS,
    faq: [
      FREE,
      SELF_BOOKING,
      { question: "Atendo em domicílio. Serve?", answer: "Serve para marcar os horários, mas o app ainda não soma o deslocamento. Por enquanto, deixe um espaço entre um atendimento e outro." },
      WHERE,
    ],
    screenshot: shot("manicure", "Agenda de uma manicure, com os atendimentos do dia e o tempo livre"),
  },
  salon: {
    who: "salões de beleza",
    headline: ["Enquanto a cor age,", "cabe mais um corte."],
    subtitle:
      "A agenda de cada profissional, com a pausa da coloração livre para encaixar outra pessoa sem bagunçar o dia.",
    featuresTitle: "O dia do salão, sem buraco",
    features: [
      { icon: "calendar", title: "Pausa que vira horário", text: "Diga quando a cor começa a agir e por quanto tempo: o espaço aparece livre na agenda." },
      { icon: "users", title: "Uma coluna por profissional", text: "Cada um com os seus dias, o seu expediente e o seu tempo livre." },
      { icon: "health", title: "Hora de voltar", text: "Dê um prazo à coloração, e o app mostra quem já devia ter retocado." },
      { icon: "devices", title: "Fórmulas na ficha", text: "Anote a mistura usada em cada visita, com data, e repita o tom na próxima." },
      { icon: "money", title: "Caixa e comissão", text: "O que entrou no dia e no mês e a parte de cada profissional." },
      { icon: "block", title: "Sem horário dobrado", text: "O app recusa dois atendimentos do mesmo profissional ao mesmo tempo, mesmo vindos de dois aparelhos." },
    ],
    steps: SERVICE_STEPS,
    faq: [
      FREE,
      SELF_BOOKING,
      { question: "Cada profissional tem o próprio acesso?", answer: "Ainda não. O salão usa uma conta só, que pode ficar aberta em mais de um aparelho ao mesmo tempo." },
      WHERE,
    ],
    screenshot: shot("salon", "Agenda de um salão, com um corte encaixado na pausa de uma coloração"),
  },
};

/** O ramo de um endereço `/para/<slug>`, ou `null` se não existe. */
export const businessOfSlug = (slug: string): BusinessType | null =>
  (Object.keys(BUSINESS_SLUGS) as BusinessType[]).find((type) => BUSINESS_SLUGS[type] === slug) ?? null;
