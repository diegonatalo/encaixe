import { createContext, useContext, useEffect, useSyncExternalStore } from "react";
import { businessOf, countOf, pickBusiness } from "@/lib/business";
import { fullFixedSlot, type CapacityData } from "@/lib/capacity";
import { formatDateBr, todayKey } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { ACCOUNT_LIMITS, accountLimitText } from "@/lib/limits";
import { removePaymentsOfStudent, setPayment } from "@/lib/payments";
import {
  feeAmount,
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
import type { StudioState } from "@/lib/studio-changes";
import type { StudioStore } from "@/lib/studio-store";
import { removeSlotFromStudents, sortStudents } from "@/lib/students";
import { sortTeam, sortWeekdays, validateProfessional, type ProfessionalDraft } from "@/lib/team";
import type {
  BlockedPeriod,
  Booking,
  BookingStatus,
  BusinessType,
  ClassSlot,
  DateKey,
  MonthKey,
  Student,
  StudioSettings,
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
 * aparelho gravou. Sem limpeza no efeito de propósito: a tela escondida pelo Next roda
 * a limpeza, mas o rascunho continua lá.
 */
export const useHoldReload = (name: string, open: boolean) => {
  const store = useStudioStore();
  useEffect(() => store.hold(name, open), [store, name, open]);
};

/** Vocabulário e ficha do ramo da conta, para componentes que só exibem dados. */
export const useBusiness = () => {
  const store = useStudioStore();
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  return businessOf(state.settings);
};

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

  /** Escolhe o ramo; com a grade vazia, aplica também a duração e as vagas sugeridas. */
  const chooseBusiness = (type: BusinessType) =>
    update((s) => ({ ...s, settings: pickBusiness(s.settings, type, s.slots.length > 0) }));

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
    const error = validateService(clean, current().services, editingId);
    if (error) return error;
    update((s) => ({
      ...s,
      services: editingId
        ? s.services.map((x) => (x.id === editingId ? { ...x, ...clean } : x))
        : [...s.services, { id: newId(), ...clean }],
    }));
    return null;
  };

  const removeService = (serviceId: string) =>
    update((s) => ({ ...s, services: s.services.filter((x) => x.id !== serviceId) }));

  /** Cria ou atualiza um profissional. Devolve a mensagem de erro, ou `null`. */
  const saveProfessional = (draft: ProfessionalDraft, editingId: string | null) => {
    if (!editingId && current().professionals.length >= ACCOUNT_LIMITS.professionals)
      return accountLimitText(ACCOUNT_LIMITS.professionals, "profissionais");
    const clean = { ...draft, name: draft.name.trim(), weekdays: sortWeekdays(draft.weekdays) };
    const error = validateProfessional(clean);
    if (error) return error;
    update((s) => ({
      ...s,
      professionals: editingId
        ? s.professionals.map((x) => (x.id === editingId ? { ...x, ...clean } : x))
        : [...s.professionals, { id: newId(), ...clean }],
    }));
    return null;
  };

  const removeProfessional = (professionalId: string) =>
    update((s) => ({ ...s, professionals: s.professionals.filter((x) => x.id !== professionalId) }));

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
  const saveStudent = (student: Student) => {
    const s = current();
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
    }));

  /** Ao marcar como pago, grava o valor atual da mensalidade do aluno. */
  const markPayment = (studentId: string, month: MonthKey, paid: boolean, today: DateKey) =>
    update((s) => {
      const fee = s.students.find((x) => x.id === studentId)?.monthlyFee;
      const amount = fee ? (feeAmount(fee, s.plans) ?? 0) : 0;
      return { ...s, payments: setPayment(s.payments, studentId, month, paid, today, amount) };
    });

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
    slots,
    students,
    payments: state.payments,
    markPayment,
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
