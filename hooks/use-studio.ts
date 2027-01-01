import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore } from "react";
import {
  appointmentsOn,
  clashOfAppointment,
  clashOfStanding,
  formatRange,
  upcomingOf,
  validateAppointment,
  validateStanding,
  weeklyLabel,
  withoutStanding,
  type Clash,
} from "@/lib/appointments";
import { clubOf, validateVisitPayment } from "@/lib/cash";
import { businessOf, countOf, pickBusiness } from "@/lib/business";
import { fullFixedSlot, type CapacityData } from "@/lib/capacity";
import { formatDateBr, secondsNow, todayKey, weekdayOf } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { ACCOUNT_LIMITS, accountLimitText } from "@/lib/limits";
import { validateQueueEntry } from "@/lib/queue";
import {
  formatMonth,
  FUTURE_RECEIPT,
  monthOf,
  removePaymentsOfStudent,
  setPayment,
  validateReceipt,
  type Receipt,
} from "@/lib/payments";
import {
  sortPlans,
  studentsOnPlan,
  validatePlan,
  type PlanDraft,
} from "@/lib/plans";
import {
  addMakeup,
  addTrial,
  buildSession,
  reactivationBlock,
  removeBooking,
  removeBookingsOfBlockedPeriod,
  removeBookingsOfSlotsLeft,
  removeUpcomingBookingsOfSlot,
  removeBookingsOfStudent,
  setAttendance,
  setBookingStatus,
  sortBlockedPeriods,
  validateBlockedPeriod,
  type ReactivationBlock,
} from "@/lib/schedule";
import { validateSettings } from "@/lib/settings";
import { sortServices, validateService, type ServiceDraft } from "@/lib/services";
import { formatSlot, slotsOverlap, sortSlots, validateNewSlot } from "@/lib/slots";
import { isEmptyStudio, type StudioState } from "@/lib/studio-changes";
import type { StudioStore } from "@/lib/studio-store";
import { listText } from "@/lib/text";
import { removeSlotFromStudents, sortStudents } from "@/lib/students";
import { sortTeam, sortWeekdays, validateProfessional, type ProfessionalDraft } from "@/lib/team";
import type {
  Appointment,
  BlockedPeriod,
  Booking,
  BookingStatus,
  BusinessType,
  ClassSlot,
  DateKey,
  MonthKey,
  QueueEntry,
  Standing,
  Student,
  StudioSettings,
  VisitPayment,
} from "@/types/pilates";

export const StudioContext = createContext<StudioStore | null>(null);

const useStudioStore = () => {
  const store = useContext(StudioContext);
  if (!store) throw new Error("useStudio must be used inside <StudioProvider>");
  return store;
};

/** Se o salvamento em segundo plano está em andamento ou falhou. */
export const useSyncStatus = () => {
  const store = useStudioStore();
  return useSyncExternalStore(store.subscribe, store.getStatus, store.getStatus);
};

/**
 * Enquanto o formulário `name` estiver aberto com um rascunho, os dados embaixo dele
 * não mudam sozinhos (`store.reload`): salvar depois passaria por cima do que o outro
 * aparelho gravou. Sem limpeza no efeito de propósito: a tela escondida ou descartada pelo
 * Next roda a limpeza, mas o rascunho continua lá (ver `useKeptState`).
 */
export const useHoldReload = (name: string, open: boolean) => {
  const store = useStudioStore();
  useEffect(() => store.hold(name, open), [store, name, open]);
};

/**
 * Diz ao app se o formulário `name` tem algo digitado que fechar a aba perderia. Sem limpeza,
 * pelo mesmo motivo de `useHoldReload`, que também esquece o rascunho quando ele fecha.
 */
export const useMarkDraft = (name: string) => {
  const store = useStudioStore();
  return useCallback((dirty: boolean) => store.markDraft(name, dirty), [store, name]);
};

/**
 * `useState` para o que se preenche no formulário `name`: o valor também fica no store, que mora
 * acima das rotas, e volta com a tela quando ela é montada de novo. O Next descarta as telas
 * visitadas há mais tempo, e o app tem mais abas do que ele guarda. Só na memória da aba: nada
 * vai para o armazenamento do navegador. Fechar o formulário (`useHoldReload`) esquece tudo.
 */
export const useKeptState = <T,>(name: string, field: string, initial: T | (() => T)) => {
  const store = useStudioStore();
  const [value, setValue] = useState<T>(() =>
    store.isKept(name, field)
      ? (store.getKept(name, field) as T)
      : initial instanceof Function
        ? initial()
        : initial,
  );
  // em todo render de propósito: reabrir o formulário com os mesmos valores também guarda
  useEffect(() => store.keep(name, field, value));
  return [value, setValue] as const;
};

/** Esquece o que foi digitado no formulário `name`, quando outro toma o lugar dele. */
export const useForget = (name: string) => {
  const store = useStudioStore();
  return useCallback(() => store.forget(name), [store, name]);
};

/** Vocabulário e ficha do ramo da conta, para componentes que só exibem dados. */
export const useBusiness = () => {
  const store = useStudioStore();
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  return businessOf(state.settings);
};

/** O que a tela de marcar atendimento preenche. */
export type AppointmentDraft = Pick<
  Appointment,
  "date" | "start" | "professionalId" | "serviceId" | "studentId" | "guestName"
> & {
  /** Repete toda semana: cria um cliente fixo, em vez de um atendimento só. */
  weekly: boolean;
};

export type QueueDraft = Pick<QueueEntry, "serviceId" | "professionalId" | "studentId" | "guestName">;

/** Dados do estúdio e as operações que mantêm tudo coerente. */
export const useStudio = () => {
  const store = useStudioStore();
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  const slots = sortSlots(state.slots);
  const students = sortStudents(state.students);
  const blockedPeriods = sortBlockedPeriods(state.blockedPeriods);
  const plans = sortPlans(state.plans);
  const services = sortServices(state.services);
  const professionals = sortTeam(state.professionals);
  const settings = state.settings;

  /** Lê o estado mais recente (não o do último render) e grava o resultado. */
  const update = (change: (current: StudioState) => StudioState) => store.update(change);
  const current = () => store.getState();

  /**
   * Escolhe o ramo; com a grade vazia, aplica também a duração e as vagas sugeridas, e
   * com a conta vazia, a agenda do ramo.
   */
  const chooseBusiness = (type: BusinessType) =>
    update((s) => ({ ...s, settings: pickBusiness(s.settings, type, { hasSlots: s.slots.length > 0, empty: isEmptyStudio(s) }) }));

  /** Devolve a mensagem de erro, ou `null` quando salvou. */
  const saveSettings = (next: StudioSettings) => {
    const error = validateSettings(next, current().slots, current().settings);
    if (error) return error;
    update((s) => ({ ...s, settings: next }));
    return null;
  };

  /** Cria ou atualiza um plano. Devolve a mensagem de erro, ou `null`. */
  const savePlan = (draft: PlanDraft, editingId: string | null) => {
    if (!editingId && current().plans.length >= ACCOUNT_LIMITS.plans)
      return accountLimitText(ACCOUNT_LIMITS.plans, "planos");
    const clean = { ...draft, name: draft.name.trim() };
    const error = validatePlan(clean, current().plans, editingId);
    if (error) return error;
    update((s) => ({
      ...s,
      plans: editingId
        ? s.plans.map((p) => (p.id === editingId ? { ...p, ...clean } : p))
        : [...s.plans, { id: newId(), ...clean }],
    }));
    return null;
  };

  /** Só exclui plano sem alunos. Devolve a mensagem de erro, ou `null`. */
  const removePlan = (planId: string) => {
    const using = studentsOnPlan(planId, current().students).length;
    if (using > 0)
      return `Este plano está na ficha de ${countOf(using, businessOf(current().settings).client)}. Troque o plano ${using === 1 ? "dele" : "deles"} antes de excluir.`;
    update((s) => ({ ...s, plans: s.plans.filter((p) => p.id !== planId) }));
    return null;
  };

  /** Cria ou atualiza um serviço. Devolve a mensagem de erro, ou `null`. */
  const saveService = (draft: ServiceDraft, editingId: string | null) => {
    if (!editingId && current().services.length >= ACCOUNT_LIMITS.services)
      return accountLimitText(ACCOUNT_LIMITS.services, "serviços");
    const clean = { ...draft, name: draft.name.trim() };
    if (!clean.gap) delete clean.gap;
    if (clean.returnDays === undefined) delete clean.returnDays;
    const error = validateService(clean, current().services, editingId);
    if (error) return error;
    update((s) => ({
      ...s,
      services: editingId
        ? s.services.map((x) => (x.id === editingId ? { id: x.id, ...clean } : x))
        : [...s.services, { id: newId(), ...clean }],
    }));
    return null;
  };

  /** De quem são os horários fixos, para saber em que ficha encerrar: "Caio e Bia (inativo)". */
  const fixedNames = (standings: Standing[]) => {
    const s = current();
    const people = [...new Set(standings.map((x) => x.studentId))].map((id) => s.students.find((x) => x.id === id));
    return listText(
      people.map((x) => (x ? `${x.name}${x.active ? "" : " (inativo)"}` : businessOf(s.settings).client.one)),
      5,
    );
  };

  /** Só exclui um serviço que nenhum cliente fixo, clube ou pessoa na fila usa. Devolve a mensagem de erro, ou `null`. */
  const removeService = (serviceId: string) => {
    const using = current().standings.filter((x) => x.serviceId === serviceId);
    if (using.length > 0)
      return `Este serviço está em ${using.length} ${using.length === 1 ? "horário fixo" : "horários fixos"}. Encerre na ficha de ${fixedNames(using)} antes de excluir.`;
    const today = todayKey(current().settings.timeZone);
    if (current().queue.some((q) => q.serviceId === serviceId && q.date === today))
      return "Alguém na fila espera por este serviço. Encaixe ou tire da fila antes de excluir.";
    const club = current().plans.find((p) => p.club?.serviceId === serviceId);
    if (club) return `Este serviço está no clube ${club.name}. Troque o serviço do clube antes de excluir.`;
    update((s) => ({ ...s, services: s.services.filter((x) => x.id !== serviceId) }));
    return null;
  };

  /** Cria ou atualiza um profissional. Devolve a mensagem de erro, ou `null`. */
  const saveProfessional = (draft: ProfessionalDraft, editingId: string | null) => {
    if (!editingId && current().professionals.length >= ACCOUNT_LIMITS.professionals)
      return accountLimitText(ACCOUNT_LIMITS.professionals, "profissionais");
    const clean = { ...draft, name: draft.name.trim(), weekdays: sortWeekdays(draft.weekdays) };
    // campo vazio ou zero: sem comissão
    if (!clean.commission) delete clean.commission;
    const error = validateProfessional(clean);
    if (error) return error;
    update((s) => ({
      ...s,
      professionals: editingId
        ? s.professionals.map((x) => (x.id === editingId ? { id: x.id, ...clean } : x))
        : [...s.professionals, { id: newId(), ...clean }],
    }));
    return null;
  };

  /** Só exclui quem não tem atendimento por vir. Devolve a mensagem de erro, ou `null`. */
  const removeProfessional = (professionalId: string) => {
    const s = current();
    const fixed = s.standings.filter((x) => x.professionalId === professionalId);
    const marked = upcomingOf(professionalId, { ...s, standings: [] }, todayKey(s.settings.timeZone)) > 0;
    if (marked || fixed.length > 0)
      return [
        "Este profissional ainda tem compromissos.",
        ...(marked ? ["Desmarque os atendimentos dele na agenda."] : []),
        ...(fixed.length > 0 ? [`Encerre o horário fixo na ficha de ${fixedNames(fixed)}.`] : []),
        "Depois, exclua.",
      ].join(" ");
    update((latest) => ({ ...latest, professionals: latest.professionals.filter((x) => x.id !== professionalId) }));
    return null;
  };

  /** Quem já ocupa o horário, para a tela explicar por que não marcou. */
  const clashText = (clash: Clash, professionalId: string) => {
    const s = current();
    const professional = s.professionals.find((x) => x.id === professionalId)?.name ?? "o profissional";
    const who =
      clash.guestName ??
      s.students.find((x) => x.id === clash.studentId)?.name ??
      businessOf(s.settings).client.one;
    const when = clash.date ? `em ${formatDateBr(clash.date)}` : "toda semana";
    return `Horário ocupado: ${professional} atende ${who} das ${formatRange(clash)} ${when}.`;
  };

  /**
   * Marca um atendimento ou um cliente fixo. Com `queueId`, encaixa quem estava na fila e
   * tira a pessoa dela. Devolve a mensagem de erro, ou `null` quando marcou.
   */
  const addAppointment = ({ weekly, ...draft }: AppointmentDraft, queueId?: string): string | null => {
    const s = current();
    if (queueId && !s.queue.some((q) => q.id === queueId)) return "Esta pessoa já saiu da fila.";
    const service = s.services.find((x) => x.id === draft.serviceId);
    if (!service || !s.professionals.some((x) => x.id === draft.professionalId))
      return "O serviço ou o profissional não existe mais. Volte e escolha de novo.";
    if (weekly && draft.studentId) {
      if (s.standings.length >= ACCOUNT_LIMITS.standings)
        return accountLimitText(ACCOUNT_LIMITS.standings, "horários fixos");
      const standing: Standing = {
        id: newId(),
        studentId: draft.studentId,
        professionalId: draft.professionalId,
        serviceId: service.id,
        minutes: service.minutes,
        ...(service.gap ? { gap: service.gap } : {}),
        weekday: weekdayOf(draft.date),
        start: draft.start,
        since: draft.date,
      };
      const error = validateStanding(standing);
      if (error) return error;
      const clash = clashOfStanding(standing, s);
      if (clash) return clashText(clash, standing.professionalId);
      update((latest) => ({ ...latest, standings: [...latest.standings, standing] }));
      return null;
    }
    const appointment: Appointment = {
      // o id de quem estava na fila: dois aparelhos não encaixam a mesma pessoa duas vezes
      id: queueId ?? newId(),
      ...draft,
      minutes: service.minutes,
      ...(service.gap ? { gap: service.gap } : {}),
      serviceName: service.name,
      price: service.price,
      status: "scheduled",
      standingId: null,
    };
    const error = validateAppointment(appointment);
    if (error) return error;
    const clash = clashOfAppointment(appointment, s);
    if (clash) return clashText(clash, appointment.professionalId);
    update((latest) => ({
      ...latest,
      appointments: [...latest.appointments, appointment],
      queue: queueId ? latest.queue.filter((q) => q.id !== queueId) : latest.queue,
    }));
    return null;
  };

  /** Põe na fila de hoje quem chegou agora. Devolve a mensagem de erro, ou `null`. */
  const joinQueue = (draft: QueueDraft): string | null => {
    const s = current();
    const { timeZone } = s.settings;
    const date = todayKey(timeZone);
    // a fila vale só no dia: a de ontem sai junto
    const waiting = s.queue.filter((q) => q.date === date);
    if (waiting.length >= ACCOUNT_LIMITS.queue) return `A fila chegou ao limite de ${ACCOUNT_LIMITS.queue} pessoas.`;
    if (draft.studentId && waiting.some((q) => q.studentId === draft.studentId)) return "Esta pessoa já está na fila.";
    // no mesmo segundo (ou com o relógio atrasado), quem entra depois continua atrás
    const last = Math.max(-1, ...waiting.map((q) => q.arrived));
    const arrived = Math.min(Math.max(secondsNow(timeZone), last + 1), 24 * 60 * 60 - 1);
    const entry: QueueEntry = { id: newId(), date, arrived, ...draft };
    const error = validateQueueEntry(entry);
    if (error) return error;
    update((latest) => ({ ...latest, queue: [...latest.queue.filter((q) => q.date === date), entry] }));
    return null;
  };

  const leaveQueue = (entryId: string) =>
    update((s) => ({ ...s, queue: s.queue.filter((q) => q.id !== entryId) }));

  /** Grava o atendimento com a situação nova; o de um cliente fixo só vira registro aqui. */
  const markAppointment = (appointment: Appointment, status: BookingStatus) =>
    update((s) => ({
      ...s,
      appointments: s.appointments.some((a) => a.id === appointment.id)
        ? s.appointments.map((a) => (a.id === appointment.id ? { ...a, status } : a))
        : [...s.appointments, { ...appointment, status }],
    }));

  /**
   * Grava o recebimento de um atendimento, com a comissão de hoje do profissional; quem
   * pagou veio. Devolve a mensagem de erro, ou `null` quando gravou.
   */
  const payAppointment = (
    appointment: Appointment,
    payment: Omit<VisitPayment, "commission">,
  ): string | null => {
    const s = current();
    const today = todayKey(s.settings.timeZone);
    if (payment.paidAt > today) return FUTURE_RECEIPT;
    const commission = s.professionals.find((x) => x.id === appointment.professionalId)?.commission ?? 0;
    const paid = { ...payment, commission };
    if (payment.method === "club") {
      const month = monthOf(appointment.date);
      const student = s.students.find((x) => x.id === appointment.studentId) ?? null;
      const club = clubOf(student, s.plans, month, s.appointments, appointment.id);
      if (!club || club.club.serviceId !== appointment.serviceId) return "O clube desta ficha não inclui este serviço.";
      if (club.left === 0) return `O clube já foi todo usado em ${formatMonth(month)}.`;
      paid.amount = club.value;
    }
    const error = validateVisitPayment(paid, appointment);
    if (error) return error;
    const status =
      appointment.status === "scheduled" && appointment.date <= today ? "present" : appointment.status;
    const next = { ...appointment, status, payment: paid };
    update((latest) => ({
      ...latest,
      appointments: latest.appointments.some((a) => a.id === next.id)
        ? latest.appointments.map((a) => (a.id === next.id ? { ...a, status, payment: paid } : a))
        : [...latest.appointments, next],
    }));
    return null;
  };

  /** Desfaz o recebimento; a presença fica. */
  const undoPayment = (appointmentId: string) =>
    update((s) => ({
      ...s,
      appointments: s.appointments.map((a) => {
        if (a.id !== appointmentId) return a;
        const rest = { ...a };
        delete rest.payment;
        return rest;
      }),
    }));

  /**
   * Muda o dia, a hora ou o profissional de um atendimento. O de um cliente fixo muda só
   * naquela semana: em outro dia, o original fica desmarcado e entra um avulso no lugar.
   * Devolve a mensagem de erro, ou `null` quando mudou.
   */
  const moveAppointment = (
    appointment: Appointment,
    to: Pick<Appointment, "date" | "start" | "professionalId">,
  ): string | null => {
    const s = current();
    if (!s.professionals.some((x) => x.id === to.professionalId))
      return "O profissional não existe mais. Volte e escolha de novo.";
    const leavesDay = appointment.standingId !== null && to.date !== appointment.date;
    const moved: Appointment = {
      ...appointment,
      ...to,
      ...(leavesDay ? { id: newId(), standingId: null } : {}),
      status: "scheduled",
    };
    const error = validateAppointment(moved);
    if (error) return error;
    const clash = clashOfAppointment(moved, s);
    if (clash) return clashText(clash, moved.professionalId);
    update((latest) => ({
      ...latest,
      appointments: [
        ...latest.appointments.filter((a) => a.id !== appointment.id),
        ...(leavesDay ? [{ ...appointment, status: "cancelled" as const }] : []),
        moved,
      ],
    }));
    return null;
  };

  /** Desmarca: o de um cliente fixo fica como "desmarcado neste dia"; os outros são apagados. */
  const cancelAppointment = (appointment: Appointment) => {
    if (current().standings.some((x) => x.id === appointment.standingId)) return markAppointment(appointment, "cancelled");
    update((s) => ({ ...s, appointments: s.appointments.filter((a) => a.id !== appointment.id) }));
  };

  /** Desfaz o "desmarcar só neste dia". Devolve a mensagem de erro se o horário já foi ocupado, ou `null`. */
  const restoreAppointment = (appointment: Appointment) => {
    const standing = current().standings.find((x) => x.id === appointment.standingId);
    // o fixo volta ao horário da regra, mesmo que a hora daquele dia tenha mudado antes
    const { start, minutes, gap, professionalId } = standing ?? appointment;
    const restored: Appointment = { ...appointment, start, minutes, professionalId, status: "scheduled" };
    delete restored.gap;
    if (gap) restored.gap = gap;
    const clash = clashOfAppointment(restored, current());
    if (clash) return clashText(clash, professionalId);
    update((s) => {
      const appointments = s.appointments.filter((a) => a.id !== appointment.id);
      // sem a regra (encerrada, ficha inativa ou dia bloqueado) nada voltaria sozinho: fica gravado
      const back = appointmentsOn(appointment.date, { ...s, appointments }).some((a) => a.id === appointment.id);
      return { ...s, appointments: back ? appointments : [...appointments, restored] };
    });
    return null;
  };

  /** Encerra um cliente fixo: o que já teve presença ou falta fica no histórico. */
  const endStanding = (standingId: string) =>
    update((s) => ({
      ...s,
      standings: s.standings.filter((x) => x.id !== standingId),
      appointments: withoutStanding(s.appointments, standingId, todayKey(s.settings.timeZone)),
    }));

  /** Devolve a mensagem de erro, ou `null` quando adicionou. */
  const addSlot = (candidate: Pick<ClassSlot, "weekday" | "startTime">) => {
    if (current().slots.length >= ACCOUNT_LIMITS.slots) return accountLimitText(ACCOUNT_LIMITS.slots, "horários");
    const error = validateNewSlot(candidate, current().slots, current().settings);
    if (error) return error;
    update((s) => ({ ...s, slots: [...s.slots, { id: newId(), ...candidate }] }));
    return null;
  };

  /** Cria vários horários de uma vez, pulando os que conflitam. Devolve quantos criou. */
  const addSlots = (candidates: Pick<ClassSlot, "weekday" | "startTime">[]) => {
    const before = current().slots;
    const next = [...before];
    for (const candidate of candidates) {
      if (next.length >= ACCOUNT_LIMITS.slots) break;
      if (next.some((slot) => slotsOverlap(slot, candidate, current().settings))) continue;
      next.push({ id: newId(), ...candidate });
    }
    update((s) => ({ ...s, slots: next }));
    return next.length - before.length;
  };

  const removeSlot = (slotId: string) =>
    update((s) => ({
      ...s,
      slots: s.slots.filter((slot) => slot.id !== slotId),
      students: removeSlotFromStudents(s.students, slotId),
      bookings: removeUpcomingBookingsOfSlot(s.bookings, slotId, todayKey(current().settings.timeZone)),
    }));

  /**
   * Grava a ficha. Devolve a mensagem de erro se um horário fixo dela não tem vaga
   * (o servidor recusaria a ficha inteira), ou `null` quando salvou.
   */
  const saveStudent = (edited: Student) => {
    const s = current();
    // um horário excluído com a ficha aberta continua no rascunho, e o servidor recusaria a ficha
    const student = { ...edited, slotIds: edited.slotIds.filter((id) => s.slots.some((slot) => slot.id === id)) };
    const students = s.students.some((x) => x.id === student.id)
      ? s.students.map((x) => (x.id === student.id ? student : x))
      : [...s.students, student];
    if (student.active) {
      const before: CapacityData = { ...s, capacity: s.settings.capacity, today: todayKey(s.settings.timeZone) };
      const full = fullFixedSlot(before, { ...before, students }, student.slotIds);
      const slot = s.slots.find((x) => x.id === full?.slotId);
      if (full && slot) {
        const { client, oneOff } = businessOf(s.settings);
        const taken = `O horário de ${formatSlot(slot, s.settings.sessionMinutes)} já está com todas as vagas ocupadas`;
        return full.date
          ? `${taken} em ${formatDateBr(full.date)}, com uma reposição ou ${oneOff.label.toLowerCase()}. Libere a vaga na agenda, desmarque esse horário ou mude "${client.One} desde" para depois dessa data.`
          : `${taken}. Desmarque esse horário para salvar.`;
      }
    }
    const before = s.students.find((x) => x.id === student.id);
    // quem volta de inativo retoma o horário fixo, que outra pessoa pode ter ocupado
    if (student.active && before && !before.active) {
      for (const standing of s.standings.filter((x) => x.studentId === student.id)) {
        const clash = clashOfStanding(standing, { ...s, students });
        if (clash)
          return `${clashText(clash, standing.professionalId)} É o horário fixo desta ficha (${weeklyLabel(standing.weekday).toLowerCase()} às ${standing.start}). Libere na agenda, ou encerre o horário fixo aqui na ficha, antes de ativar.`;
      }
    }
    const left = (before?.slotIds ?? []).filter((id) => !student.slotIds.includes(id));
    update((latest) => ({
      ...latest,
      students,
      bookings: left.length
        ? removeBookingsOfSlotsLeft(latest.bookings, student.id, left, todayKey(latest.settings.timeZone))
        : latest.bookings,
    }));
    return null;
  };

  const removeStudent = (studentId: string) =>
    update((s) => ({
      ...s,
      students: s.students.filter((x) => x.id !== studentId),
      bookings: removeBookingsOfStudent(s.bookings, studentId),
      payments: removePaymentsOfStudent(s.payments, studentId),
      appointments: s.appointments.filter((a) => a.studentId !== studentId),
      standings: s.standings.filter((x) => x.studentId !== studentId),
      queue: s.queue.filter((q) => q.studentId !== studentId),
    }));

  /** Marca a mensalidade do mês como paga. Devolve a mensagem de erro, ou `null` quando gravou. */
  const payMonth = (studentId: string, month: MonthKey, receipt: Receipt): string | null => {
    const error = validateReceipt(receipt);
    if (error) return error;
    if (receipt.paidAt > todayKey(current().settings.timeZone)) return FUTURE_RECEIPT;
    update((s) => ({ ...s, payments: setPayment(s.payments, studentId, month, receipt) }));
    return null;
  };

  /** Desfaz o pagamento do mês: a data e o valor são apagados. */
  const undoMonth = (studentId: string, month: MonthKey) =>
    update((s) => ({ ...s, payments: setPayment(s.payments, studentId, month, null) }));

  const setBookings = (change: (bookings: Booking[]) => Booking[]) =>
    update((s) => ({ ...s, bookings: change(s.bookings) }));

  /**
   * Marca a presença de um aluno fixo. Devolve por que não marcou (desfazer o
   * "Desmarcou" sem vaga ou sem o crédito daquela aula), ou `null`.
   */
  const markAttendance = (
    target: { slotId: string; date: DateKey; studentId: string },
    status: BookingStatus,
  ): ReactivationBlock | null => {
    const s = current();
    const slot = s.slots.find((x) => x.id === target.slotId);
    if (slot) {
      const session = buildSession(slot, target.date, s.students, s.bookings, s.blockedPeriods, s.settings.capacity);
      const block = reactivationBlock(session, target.studentId, s.bookings, status);
      if (block) return block;
    }
    setBookings((b) => setAttendance(b, target, status, newId()));
    return null;
  };

  const bookMakeup = (target: { slotId: string; date: DateKey; studentId: string }) =>
    setBookings((b) => addMakeup(b, target, newId()));

  const bookTrial = (target: { slotId: string; date: DateKey; guestName: string }) =>
    setBookings((b) => addTrial(b, target, newId()));

  const markBooking = (bookingId: string, status: BookingStatus) =>
    setBookings((b) => setBookingStatus(b, bookingId, status));

  const cancelBooking = (bookingId: string) => setBookings((b) => removeBooking(b, bookingId));

  /**
   * Bloqueia as datas, cancela as reposições marcadas nelas (o crédito volta) e tira o
   * crédito de quem já tinha desmarcado uma aula nelas.
   * Devolve a mensagem de erro, ou `null` quando bloqueou.
   */
  const addBlockedPeriod = (startDate: DateKey, endDate: DateKey, reason: string) => {
    const error = validateBlockedPeriod(startDate, endDate);
    if (error) return error;
    if (current().blockedPeriods.length >= ACCOUNT_LIMITS.blockedPeriods)
      return accountLimitText(ACCOUNT_LIMITS.blockedPeriods, "períodos bloqueados");
    // Sem motivo fica vazio: a tela mostra com o nome do ramo, que pode mudar depois.
    const period: BlockedPeriod = { id: newId(), startDate, endDate, reason: reason.trim() };
    update((s) => ({
      ...s,
      blockedPeriods: [...s.blockedPeriods, period],
      bookings: removeBookingsOfBlockedPeriod(s.bookings, period, todayKey(s.settings.timeZone)),
    }));
    return null;
  };

  const removeBlockedPeriod = (periodId: string) =>
    update((s) => ({ ...s, blockedPeriods: s.blockedPeriods.filter((p) => p.id !== periodId) }));

  return {
    /** Os dados já chegam do servidor; fica para as telas que esperavam o navegador. */
    ready: true,
    settings,
    business: businessOf(settings),
    chooseBusiness,
    saveSettings,
    addSlots,
    plans,
    savePlan,
    removePlan,
    services,
    saveService,
    removeService,
    professionals,
    saveProfessional,
    removeProfessional,
    appointments: state.appointments,
    standings: state.standings,
    queue: state.queue,
    joinQueue,
    leaveQueue,
    addAppointment,
    markAppointment,
    cancelAppointment,
    payAppointment,
    undoPayment,
    moveAppointment,
    restoreAppointment,
    endStanding,
    slots,
    students,
    payments: state.payments,
    payMonth,
    undoMonth,
    bookings: state.bookings,
    blockedPeriods,
    addSlot,
    removeSlot,
    saveStudent,
    removeStudent,
    markAttendance,
    bookMakeup,
    bookTrial,
    markBooking,
    cancelBooking,
    addBlockedPeriod,
    removeBlockedPeriod,
  };
};
