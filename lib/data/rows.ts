import type * as schema from "@/lib/db/schema";
import type {
  Appointment,
  BlockedPeriod,
  Booking,
  ClassSlot,
  MonthlyPayment,
  Plan,
  Professional,
  QueueEntry,
  Service,
  ServiceGap,
  Standing,
  Student,
  StudioSettings,
} from "@/types/pilates";

/**
 * Conversion between the app's records and the table rows. Each `toRow` copies
 * field by field, so nothing extra that arrived from the browser is stored.
 */

type Insert<T extends { $inferInsert: unknown }> = T["$inferInsert"];
type Select<T extends { $inferSelect: unknown }> = T["$inferSelect"];

export const settingsToRow = (userId: string, s: StudioSettings) => ({
  userId,
  businessType: s.businessType,
  agenda: s.agenda,
  sessionMinutes: s.sessionMinutes,
  breakMinutes: s.breakMinutes,
  capacity: s.capacity,
  timeZone: s.timeZone,
});

export const settingsFromRow = (r: Select<typeof schema.studioSettings>): StudioSettings => ({
  businessType: r.businessType,
  agenda: r.agenda,
  sessionMinutes: r.sessionMinutes,
  breakMinutes: r.breakMinutes,
  capacity: r.capacity,
  timeZone: r.timeZone,
});

export const planToRow = (userId: string, p: Plan): Insert<typeof schema.plans> => ({
  userId,
  id: p.id,
  name: p.name,
  weeklyClasses: p.weeklyClasses,
  amount: p.amount,
  club: p.club ? { serviceId: p.club.serviceId, visits: p.club.visits } : null,
});

export const planFromRow = (r: Select<typeof schema.plans>): Plan => ({
  id: r.id,
  name: r.name,
  weeklyClasses: r.weeklyClasses,
  amount: Number(r.amount),
  // absent rather than null: a tab from before the field compares rows without it
  ...(r.club ? { club: r.club } : {}),
});

const gapToRow = (gap: ServiceGap | undefined) => (gap ? { after: gap.after, minutes: gap.minutes } : null);

export const serviceToRow = (userId: string, s: Service): Insert<typeof schema.services> => ({
  userId,
  id: s.id,
  name: s.name,
  minutes: s.minutes,
  price: s.price,
  gap: gapToRow(s.gap),
  returnDays: s.returnDays ?? null,
});

export const serviceFromRow = (r: Select<typeof schema.services>): Service => ({
  id: r.id,
  name: r.name,
  minutes: r.minutes,
  price: Number(r.price),
  ...(r.gap ? { gap: r.gap } : {}),
  ...(r.returnDays ? { returnDays: r.returnDays } : {}),
});

export const professionalToRow = (userId: string, p: Professional): Insert<typeof schema.professionals> => ({
  userId,
  id: p.id,
  name: p.name,
  weekdays: [...p.weekdays],
  startTime: p.start,
  endTime: p.end,
  pause: p.pause ? { start: p.pause.start, end: p.pause.end } : null,
  commission: p.commission ? String(p.commission) : null,
});

export const professionalFromRow = (r: Select<typeof schema.professionals>): Professional => ({
  id: r.id,
  name: r.name,
  weekdays: r.weekdays,
  start: r.startTime,
  end: r.endTime,
  pause: r.pause,
  ...(r.commission ? { commission: Number(r.commission) } : {}),
});

export const appointmentToRow = (userId: string, a: Appointment): Insert<typeof schema.appointments> => ({
  userId,
  id: a.id,
  date: a.date,
  startTime: a.start,
  minutes: a.minutes,
  professionalId: a.professionalId,
  serviceId: a.serviceId,
  serviceName: a.serviceName,
  price: a.price,
  studentId: a.studentId,
  guestName: a.guestName,
  status: a.status,
  standingId: a.standingId,
  gap: gapToRow(a.gap),
  payment: a.payment
    ? { method: a.payment.method, amount: a.payment.amount, paidAt: a.payment.paidAt, commission: a.payment.commission }
    : null,
});

export const appointmentFromRow = (r: Select<typeof schema.appointments>): Appointment => ({
  id: r.id,
  date: r.date,
  start: r.startTime,
  minutes: r.minutes,
  professionalId: r.professionalId,
  serviceId: r.serviceId,
  serviceName: r.serviceName,
  price: Number(r.price),
  studentId: r.studentId,
  guestName: r.guestName,
  status: r.status,
  standingId: r.standingId,
  ...(r.gap ? { gap: r.gap } : {}),
  ...(r.payment ? { payment: r.payment } : {}),
});

export const standingToRow = (userId: string, s: Standing): Insert<typeof schema.standings> => ({
  userId,
  id: s.id,
  studentId: s.studentId,
  professionalId: s.professionalId,
  serviceId: s.serviceId,
  minutes: s.minutes,
  gap: gapToRow(s.gap),
  weekday: s.weekday,
  startTime: s.start,
  since: s.since,
});

export const standingFromRow = (r: Select<typeof schema.standings>): Standing => ({
  id: r.id,
  studentId: r.studentId,
  professionalId: r.professionalId,
  serviceId: r.serviceId,
  minutes: r.minutes,
  ...(r.gap ? { gap: r.gap } : {}),
  weekday: r.weekday,
  start: r.startTime,
  since: r.since,
});

export const queueToRow = (userId: string, q: QueueEntry): Insert<typeof schema.queue> => ({
  userId,
  id: q.id,
  date: q.date,
  arrived: q.arrived,
  serviceId: q.serviceId,
  professionalId: q.professionalId,
  studentId: q.studentId,
  guestName: q.guestName,
});

export const queueFromRow = (r: Select<typeof schema.queue>): QueueEntry => ({
  id: r.id,
  date: r.date,
  arrived: r.arrived,
  serviceId: r.serviceId,
  professionalId: r.professionalId,
  studentId: r.studentId,
  guestName: r.guestName,
});

export const slotToRow = (userId: string, s: ClassSlot): Insert<typeof schema.slots> => ({
  userId,
  id: s.id,
  weekday: s.weekday,
  startTime: s.startTime,
});

export const slotFromRow = (r: Select<typeof schema.slots>): ClassSlot => ({
  id: r.id,
  weekday: r.weekday,
  startTime: r.startTime,
});

export const studentToRow = (userId: string, s: Student): Insert<typeof schema.students> => ({
  userId,
  id: s.id,
  name: s.name,
  phone: s.phone,
  birthDate: s.birthDate,
  startedAt: s.startedAt,
  active: s.active,
  // ausente numa aba aberta antes do campo existir; a mesclagem já pôs o valor salvo
  pauses: (s.pauses ?? []).map(({ from, to }) => ({ from, to })),
  slotIds: [...s.slotIds],
  health: {
    injuries: s.health.injuries,
    surgeries: s.health.surgeries,
    restrictions: s.health.restrictions,
    medicalClearance: s.health.medicalClearance,
    emergencyContact: s.health.emergencyContact,
  },
  attention: s.attention,
  goals: s.goals,
  evolution: s.evolution.map(({ id, date, text }) => ({ id, date, text })),
  monthlyFee: s.monthlyFee
    ? { planId: s.monthlyFee.planId, customAmount: s.monthlyFee.customAmount, dueDay: s.monthlyFee.dueDay }
    : null,
  // ausente numa aba aberta antes do campo existir; a mesclagem já pôs o valor salvo
  healthConsentAt: s.healthConsentAt ?? null,
});

export const studentFromRow = (r: Select<typeof schema.students>): Student => ({
  id: r.id,
  name: r.name,
  phone: r.phone,
  birthDate: r.birthDate,
  startedAt: r.startedAt,
  active: r.active,
  pauses: r.pauses,
  slotIds: r.slotIds,
  health: r.health,
  attention: r.attention,
  goals: r.goals,
  evolution: r.evolution,
  monthlyFee: r.monthlyFee,
  healthConsentAt: r.healthConsentAt,
});

export const bookingToRow = (userId: string, b: Booking): Insert<typeof schema.bookings> => ({
  userId,
  id: b.id,
  slotId: b.slotId,
  date: b.date,
  kind: b.kind,
  status: b.status,
  studentId: b.studentId,
  guestName: b.guestName,
});

export const bookingFromRow = (r: Select<typeof schema.bookings>): Booking => ({
  id: r.id,
  slotId: r.slotId,
  date: r.date,
  kind: r.kind,
  status: r.status,
  studentId: r.studentId,
  guestName: r.guestName,
});

export const blockedToRow = (userId: string, b: BlockedPeriod): Insert<typeof schema.blockedPeriods> => ({
  userId,
  id: b.id,
  startDate: b.startDate,
  endDate: b.endDate,
  reason: b.reason,
});

export const blockedFromRow = (r: Select<typeof schema.blockedPeriods>): BlockedPeriod => ({
  id: r.id,
  startDate: r.startDate,
  endDate: r.endDate,
  reason: r.reason,
});

export const paymentToRow = (userId: string, p: MonthlyPayment): Insert<typeof schema.payments> => ({
  userId,
  studentId: p.studentId,
  month: p.month,
  paid: p.paid,
  paidAt: p.paidAt,
  amount: p.amount,
});

export const paymentFromRow = (r: Select<typeof schema.payments>): MonthlyPayment => ({
  studentId: r.studentId,
  month: r.month,
  paid: r.paid,
  paidAt: r.paidAt,
  amount: Number(r.amount),
});
