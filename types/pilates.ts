/** Data no formato `YYYY-MM-DD`. */
export type DateKey = string;
/** Hora no formato `HH:mm`. */
export type TimeOfDay = string;
/** Mês no formato `YYYY-MM`. */
export type MonthKey = string;
/** 0 = domingo ... 6 = sábado, igual a `Date#getDay`. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** Ramo de quem usa o app; muda o vocabulário e a ficha (veja `lib/business.ts`). */
export type BusinessType = "pilates" | "personal" | "tutor" | "psychology" | "barber" | "manicure" | "salon";

/** `grid`: horários fixos na semana, com vagas. `service`: cada atendimento dura o que o serviço dura. */
export type AgendaKind = "grid" | "service";

/** Como o negócio funciona; vale para todos os horários. */
export type StudioSettings = {
  /** Escolhida pelo ramo enquanto a conta está vazia; depois não muda. */
  agenda: AgendaKind;
  /** `null` até a conta escolher o ramo, na primeira visita. */
  businessType: BusinessType | null;
  /** Duração de cada sessão, em minutos. */
  sessionMinutes: number;
  /** Intervalo mínimo entre o fim de uma sessão e o início da próxima. */
  breakMinutes: number;
  /** Clientes por horário. */
  capacity: number;
  /** Fuso do estúdio (IANA, ex. `America/Sao_Paulo`): define o "hoje" em qualquer aparelho. */
  timeZone: string;
};

/** Horário fixo da grade semanal. A duração e a capacidade vêm de `StudioSettings`. */
export type ClassSlot = {
  id: string;
  weekday: Weekday;
  startTime: TimeOfDay;
};

/** Plano do estúdio, por exemplo "2x por semana" por R$ 280. */
export type Plan = {
  id: string;
  name: string;
  /** Aulas por semana que o plano dá direito. */
  weeklyClasses: number;
  /** Mensalidade em reais. */
  amount: number;
  /** Só no clube da agenda por serviço: o que a mensalidade inclui por mês. */
  club?: ClubPlan;
};

/** Clube: `visits` atendimentos do serviço por mês. */
export type ClubPlan = { serviceId: string; visits: number };

/** O que o profissional faz, na agenda por serviço: "Corte", 40 min, R$ 50. */
export type Service = {
  id: string;
  name: string;
  minutes: number;
  /** Preço em reais; zero é cortesia. */
  price: number;
  gap?: ServiceGap;
  /** Em quantos dias a pessoa deveria voltar; sem o campo, não tem prazo. */
  returnDays?: number;
};

/**
 * A pausa no meio de um serviço (a cor agindo): começa `after` minutos depois do início, e
 * o profissional fica livre por `minutes`. Os `minutes` do serviço já contam com ela.
 */
export type ServiceGap = { after: number; minutes: number };

/** Quem atende, com o expediente que vale toda semana. */
export type Professional = {
  id: string;
  name: string;
  weekdays: Weekday[];
  start: TimeOfDay;
  end: TimeOfDay;
  /** Pausa no meio do expediente, como o almoço. */
  pause: { start: TimeOfDay; end: TimeOfDay } | null;
  /** Percentual do valor de cada atendimento; sem o campo, não tem comissão. */
  commission?: number;
};

/**
 * Mensalidade do aluno. O valor cobrado é `customAmount` quando preenchido
 * (desconto ou valor combinado), senão o preço atual do plano.
 */
export type MonthlyFee = {
  planId: string | null;
  customAmount: number | null;
  dueDay: number;
};

export type EvolutionNote = {
  id: string;
  date: DateKey;
  text: string;
};

/** Um período em que a pessoa ficou parada: de quando saiu até quando voltou (`null`: não voltou). */
export type Pause = { from: DateKey; to: DateKey | null };

export type Student = {
  id: string;
  name: string;
  phone: string;
  birthDate: DateKey | null;
  startedAt: DateKey;
  active: boolean;
  /** As saídas e voltas, para a cobrança dos meses. Uma ficha inativada antes deste campo existir não tem a dela. */
  pauses: Pause[];
  /** Horários fixos semanais do aluno. */
  slotIds: string[];
  health: {
    injuries: string;
    surgeries: string;
    restrictions: string;
    medicalClearance: boolean;
    emergencyContact: string;
  };
  /**
   * Quando o profissional registrou que o cliente autorizou guardar os dados de saúde
   * (lesões, cirurgias, restrições e liberação médica). `null`: sem consentimento, esses
   * campos só podem ficar como estavam ou ser apagados.
   */
  healthConsentAt: DateKey | null;
  /** Exercícios com desconforto e o que evitar; aparece em destaque na sessão. */
  attention: string;
  goals: string;
  evolution: EvolutionNote[];
  monthlyFee: MonthlyFee | null;
};

export type BookingKind = "regular" | "makeup" | "trial";
export type BookingStatus = "scheduled" | "present" | "absent" | "cancelled";

/** Presença de um aluno em uma sessão (turma em uma data). */
export type Booking = {
  id: string;
  slotId: string;
  date: DateKey;
  kind: BookingKind;
  status: BookingStatus;
  /** Preenchido quando `kind` é `regular` ou `makeup`. */
  studentId: string | null;
  /** Nome de quem faz aula experimental, sem cadastro. */
  guestName: string | null;
};

/** Quem chegou sem hora marcada e espera, na agenda por serviço. Vale só no dia. */
export type QueueEntry = {
  id: string;
  date: DateKey;
  /** Segundos desde a meia-noite: dá a ordem de quem chegou no mesmo minuto. */
  arrived: number;
  serviceId: string;
  /** Com quem quer ser atendido, ou `null` se tanto faz. */
  professionalId: string | null;
  studentId: string | null;
  guestName: string | null;
};

/** Um atendimento marcado na agenda por serviço. */
export type Appointment = {
  id: string;
  date: DateKey;
  start: TimeOfDay;
  minutes: number;
  professionalId: string;
  serviceId: string;
  /** Nome e preço do serviço no dia em que foi marcado: mudar o serviço não muda o histórico. */
  serviceName: string;
  price: number;
  /** A ficha de quem vem, ou `null` para quem veio avulso (`guestName`). */
  studentId: string | null;
  guestName: string | null;
  /** `cancelled` só existe para o dia desmarcado de um cliente fixo; os outros são apagados. */
  status: BookingStatus;
  /** O cliente fixo que gerou este atendimento; o id é `occurrenceId`. */
  standingId: string | null;
  /** A pausa do serviço no dia em que foi marcado. */
  gap?: ServiceGap;
  /** O recebimento; sem o campo, ainda não foi pago. */
  payment?: VisitPayment;
};

export type PaymentMethod = "pix" | "card" | "cash" | "club";

/** O recebimento de um atendimento da agenda por serviço. */
export type VisitPayment = {
  method: PaymentMethod;
  /** O valor recebido. No clube, a parte da mensalidade que vale para a comissão. */
  amount: number;
  paidAt: DateKey;
  /** Percentual do profissional no dia do recebimento: mudar depois não muda o passado. */
  commission: number;
};

/** Cliente fixo da agenda por serviço: o mesmo horário toda semana, a partir de `since`. */
export type Standing = {
  id: string;
  studentId: string;
  professionalId: string;
  serviceId: string;
  /** Duração combinada: mudar a do serviço não invade o horário de quem vem depois. */
  minutes: number;
  /** A pausa combinada, pelo mesmo motivo. */
  gap?: ServiceGap;
  weekday: Weekday;
  start: TimeOfDay;
  since: DateKey;
};

/** Período sem aula (feriado, férias). Não gera crédito de reposição. */
export type BlockedPeriod = {
  id: string;
  startDate: DateKey;
  endDate: DateKey;
  reason: string;
};

export type MonthlyPayment = {
  studentId: string;
  month: MonthKey;
  paid: boolean;
  paidAt: DateKey | null;
  /** Valor recebido, gravado no pagamento: reajustes não mudam um mês já pago. */
  amount: number;
};
