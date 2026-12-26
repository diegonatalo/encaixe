import { hasHealthData } from "@/lib/students";
import type { AgendaKind, BusinessType, Student, StudioSettings } from "@/types/pilates";

/**
 * Each business uses the same flow (weekly grid, fixed clients, plans, one-off
 * visits); what changes is the vocabulary, the fields of the client record and the
 * modules that are on. Screens ask `hasModule`, never which business it is.
 * Every client noun is masculine in Portuguese (aluno, cliente, paciente), so
 * the screens can say "Novo …" and "Nenhum …" for all of them.
 */

type Noun = { one: string; many: string; One: string; Many: string };

const noun = (one: string, many: string): Noun => ({
  one,
  many,
  One: one[0].toUpperCase() + one.slice(1),
  Many: many[0].toUpperCase() + many.slice(1),
});

/** A text field of the record; `null` hides it. */
export type RecordField = { label: string; hint?: string } | null;

/**
 * A part of the app that a business can have on or off:
 * - `healthRecord`: health fields in the record, with consent and the LGPD notice.
 * - `makeup`: the credit of who cancelled a visit, and booking with it.
 * - `queue`: walk-ins waiting for free time today, in the agenda by service.
 * - `return`: how long until the client should come back, and who is past it.
 * - `gap`: a pause inside a service, when the professional can see someone else.
 */
export type BusinessModule = "healthRecord" | "makeup" | "queue" | "return" | "gap";

export type BusinessConfig = {
  type: BusinessType;
  modules: readonly BusinessModule[];
  /** The agenda an empty account gets when it picks this business. */
  agenda: AgendaKind;
  /** Name in the picker and on the landing. */
  label: string;
  /** One line under the name in the picker. */
  description: string;
  client: Noun;
  /** Each visit in the grid: aula, treino, sessão, atendimento. */
  session: Noun;
  /** A session without vacancies, agreeing with `session`: "lotada" for aula, "lotado" for treino. */
  sessionFull: string;
  /** A one-off visit from someone without a record. */
  oneOff: { label: string; badge: string; nameLabel: string };
  /** Texts of the section that uses the `health` fields; `null` without the `healthRecord` module. */
  record: {
    legend: string;
    injuries: RecordField;
    surgeries: RecordField;
    restrictions: RecordField;
    /** Checkbox label for `medicalClearance`. */
    clearance: string | null;
  } | null;
  emergencyContact: RecordField;
  attention: { legend: string; label: string; hint: string };
  goals: RecordField;
  evolution: { legend: string; label: string };
  /** Suggested settings when the business is picked on an empty account. */
  defaults: Omit<StudioSettings, "businessType" | "timeZone" | "agenda">;
};

const ATTENTION_HINT = "Aparece em destaque na agenda.";

export const BUSINESSES: Record<BusinessType, BusinessConfig> = {
  pilates: {
    type: "pilates",
    modules: ["healthRecord", "makeup"],
    agenda: "grid",
    label: "Estúdio de pilates",
    description: "Turmas pequenas com horário fixo, reposição e ficha de saúde.",
    client: noun("aluno", "alunos"),
    session: noun("aula", "aulas"),
    sessionFull: "lotada",
    oneOff: { label: "Aula experimental", badge: "Experimental", nameLabel: "Nome de quem vai fazer a aula" },
    record: {
      legend: "Saúde",
      injuries: { label: "Lesões e condições" },
      surgeries: { label: "Cirurgias" },
      restrictions: { label: "Restrições de movimento" },
      clearance: "Tem liberação médica",
    },
    emergencyContact: { label: "Contato de emergência" },
    attention: { legend: "Pontos de atenção", label: "Exercícios com desconforto e o que evitar", hint: ATTENTION_HINT },
    goals: { label: "Objetivos" },
    evolution: { legend: "Evolução", label: "Nova nota" },
    defaults: { sessionMinutes: 60, breakMinutes: 0, capacity: 3 },
  },
  personal: {
    type: "personal",
    modules: ["healthRecord", "makeup"],
    agenda: "grid",
    label: "Personal com academia particular",
    description: "Treinos individuais ou em grupo pequeno, com ficha de saúde.",
    client: noun("aluno", "alunos"),
    session: noun("treino", "treinos"),
    sessionFull: "lotado",
    oneOff: { label: "Treino experimental", badge: "Experimental", nameLabel: "Nome de quem vai treinar" },
    record: {
      legend: "Saúde",
      injuries: { label: "Lesões e condições" },
      surgeries: { label: "Cirurgias" },
      restrictions: { label: "Restrições e limitações" },
      clearance: "Tem liberação médica",
    },
    emergencyContact: { label: "Contato de emergência" },
    attention: { legend: "Pontos de atenção", label: "Exercícios com desconforto e o que evitar", hint: ATTENTION_HINT },
    goals: { label: "Objetivos" },
    evolution: { legend: "Evolução", label: "Nova nota" },
    defaults: { sessionMinutes: 60, breakMinutes: 0, capacity: 1 },
  },
  tutor: {
    type: "tutor",
    modules: ["makeup"],
    agenda: "grid",
    label: "Professor particular",
    description: "Aulas de idiomas, música ou reforço, com horário fixo toda semana.",
    client: noun("aluno", "alunos"),
    session: noun("aula", "aulas"),
    sessionFull: "lotada",
    oneOff: { label: "Aula experimental", badge: "Experimental", nameLabel: "Nome de quem vai fazer a aula" },
    record: null,
    emergencyContact: { label: "Responsável ou contato de emergência" },
    attention: { legend: "Pontos de atenção", label: "Dificuldades e o que reforçar", hint: ATTENTION_HINT },
    goals: { label: "Objetivos (prova, viagem, repertório…)" },
    evolution: { legend: "Evolução", label: "Nova nota" },
    defaults: { sessionMinutes: 60, breakMinutes: 0, capacity: 1 },
  },
  psychology: {
    type: "psychology",
    modules: ["healthRecord", "makeup"],
    agenda: "grid",
    label: "Psicólogo",
    description: "Sessões semanais com horário fixo e anotações com data na ficha.",
    client: noun("paciente", "pacientes"),
    session: noun("sessão", "sessões"),
    sessionFull: "lotada",
    oneOff: { label: "Primeira sessão", badge: "Primeira sessão", nameLabel: "Nome de quem vem" },
    record: {
      legend: "Acompanhamento",
      injuries: { label: "Demanda inicial" },
      surgeries: { label: "Medicação em uso" },
      restrictions: { label: "Acompanhamento médico ou psiquiátrico" },
      clearance: null,
    },
    emergencyContact: { label: "Contato de emergência" },
    attention: { legend: "Pontos de atenção", label: "Cuidados e combinados", hint: ATTENTION_HINT },
    goals: { label: "Objetivos terapêuticos" },
    evolution: { legend: "Anotações", label: "Nova anotação" },
    defaults: { sessionMinutes: 50, breakMinutes: 10, capacity: 1 },
  },
  barber: {
    type: "barber",
    modules: ["makeup", "queue", "return"],
    agenda: "service",
    label: "Barbearia",
    description: "Atendimentos com a duração de cada serviço, clientes fixos e avulsos.",
    client: noun("cliente", "clientes"),
    session: noun("atendimento", "atendimentos"),
    sessionFull: "lotado",
    oneOff: { label: "Cliente avulso", badge: "Avulso", nameLabel: "Nome do cliente" },
    record: null,
    emergencyContact: null,
    attention: { legend: "Preferências", label: "Corte, barba e produtos que prefere", hint: ATTENTION_HINT },
    goals: null,
    evolution: { legend: "Histórico", label: "Nova nota" },
    defaults: { sessionMinutes: 30, breakMinutes: 0, capacity: 1 },
  },
  manicure: {
    type: "manicure",
    modules: ["makeup", "return"],
    agenda: "service",
    label: "Manicure",
    description: "Cada serviço com a sua duração e aviso de quem já passou do prazo de voltar.",
    client: noun("cliente", "clientes"),
    session: noun("atendimento", "atendimentos"),
    sessionFull: "lotado",
    oneOff: { label: "Cliente avulso", badge: "Avulso", nameLabel: "Nome do cliente" },
    record: null,
    emergencyContact: null,
    attention: { legend: "Preferências", label: "Técnica, formato e cor que prefere", hint: ATTENTION_HINT },
    goals: null,
    evolution: { legend: "Histórico", label: "Nova nota" },
    defaults: { sessionMinutes: 60, breakMinutes: 0, capacity: 1 },
  },
  salon: {
    type: "salon",
    modules: ["makeup", "return", "gap"],
    agenda: "service",
    label: "Salão de beleza",
    description: "A agenda de cada profissional, com a pausa da cor livre para encaixar outra pessoa.",
    client: noun("cliente", "clientes"),
    session: noun("atendimento", "atendimentos"),
    sessionFull: "lotado",
    oneOff: { label: "Cliente avulso", badge: "Avulso", nameLabel: "Nome do cliente" },
    record: null,
    emergencyContact: null,
    attention: { legend: "Preferências", label: "Corte, cor e produtos que prefere", hint: ATTENTION_HINT },
    goals: null,
    evolution: { legend: "Histórico e fórmulas de cor", label: "Nova nota" },
    defaults: { sessionMinutes: 60, breakMinutes: 0, capacity: 1 },
  },
};

export const BUSINESS_ORDER: BusinessType[] = ["pilates", "personal", "tutor", "psychology", "barber", "manicure", "salon"];

/**
 * Accounts from before the choice existed were all pilates studios. The makeup credit
 * is about the seats of the grid: the agenda by service has none. The queue, the time to
 * come back and the pause are about services, which the grid does not have.
 */
export const businessOf = (
  settings: Pick<StudioSettings, "businessType"> & Partial<Pick<StudioSettings, "agenda">>,
): BusinessConfig => {
  const business = BUSINESSES[settings.businessType ?? "pilates"];
  const off: BusinessModule[] = settings.agenda === "service" ? ["makeup"] : ["queue", "return", "gap"];
  return { ...business, modules: business.modules.filter((module) => !off.includes(module)) };
};

export const hasModule = (business: Pick<BusinessConfig, "modules">, module: BusinessModule): boolean =>
  business.modules.includes(module);

type RecordFields = Pick<BusinessConfig, "record" | "emergencyContact" | "goals">;

/** Rótulos neutros: a ficha não diz em qual ramo o campo foi preenchido. */
const FROM_ANOTHER_BUSINESS = {
  record: {
    legend: "Dados de saúde",
    injuries: { label: "Lesões, condições ou demanda inicial" },
    surgeries: { label: "Cirurgias ou medicação em uso" },
    restrictions: { label: "Restrições ou acompanhamento médico" },
    clearance: "Tem liberação médica",
  },
  emergencyContact: { label: "Contato de emergência" },
  goals: { label: "Objetivos" },
} satisfies RecordFields;

/**
 * Os campos que a ficha deste cliente mostra: os do ramo da conta e os que ele não usa,
 * mas que ficaram preenchidos antes de a conta trocar de ramo. Sem isso, o dado continuaria
 * guardado sem ninguém ver, entregar ao cliente nem apagar.
 */
export const recordFieldsOf = (
  business: BusinessConfig,
  student: Pick<Student, "health" | "goals">,
): RecordFields => {
  const other = FROM_ANOTHER_BUSINESS;
  const record = business.record ?? (hasHealthData(student) ? other.record : null);
  return {
    record: record && {
      ...record,
      clearance: record.clearance ?? (student.health.medicalClearance ? other.record.clearance : null),
    },
    emergencyContact:
      business.emergencyContact ?? (student.health.emergencyContact.trim() ? other.emergencyContact : null),
    goals: business.goals ?? (student.goals.trim() ? other.goals : null),
  };
};

/** "1 aula", "3 sessões". */
export const countOf = (count: number, word: Noun) => `${count} ${count === 1 ? word.one : word.many}`;

/** "0/1 paciente fixo", "2/3 alunos fixos": o substantivo concorda com as vagas. */
export const enrolledOf = (enrolled: number, capacity: number, client: Noun) =>
  `${enrolled}/${capacity} ${capacity === 1 ? `${client.one} fixo` : `${client.many} fixos`}`;

/** Situação de um horário na agenda. Com uma vaga só, é livre ou ocupado. */
export const occupancyText = (occupied: number, capacity: number, business: BusinessConfig) => {
  if (capacity === 1 && occupied <= 1) return occupied === 1 ? "horário ocupado" : "horário livre";
  const vacancies = capacity - occupied;
  const rest =
    vacancies <= 0 ? business.sessionFull : `${vacancies} ${vacancies === 1 ? "vaga livre" : "vagas livres"}`;
  return `${occupied}/${capacity} ocupadas · ${rest}`;
};

/**
 * Settings after picking a business. The suggested duration and capacity only
 * apply while the grid is empty, so a change never breaks existing slots, and the
 * agenda only changes in an empty account: one agenda does not show what the other
 * holds. The time zone is the studio's, not the business's: it stays.
 */
export const pickBusiness = (
  settings: StudioSettings,
  type: BusinessType,
  { hasSlots, empty }: { hasSlots: boolean; empty: boolean },
): StudioSettings => ({
  ...settings,
  ...(hasSlots ? {} : BUSINESSES[type].defaults),
  ...(empty ? { agenda: BUSINESSES[type].agenda } : {}),
  businessType: type,
});
