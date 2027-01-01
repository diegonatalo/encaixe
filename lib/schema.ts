import { z } from "zod";
import { validateAppointment, validateStanding } from "@/lib/appointments";
import { isValidDateKey } from "@/lib/dates";
import { hasCents, LEGACY_LIMITS, LIMITS } from "@/lib/limits";
import { validatePlanFields } from "@/lib/plans";
import { validateBlockedPeriod, validateGuestName } from "@/lib/schedule";
import { validateServiceFields } from "@/lib/services";
import { validateQueueEntry } from "@/lib/queue";
import { validateSettingsRanges } from "@/lib/settings";
import { isValidTime } from "@/lib/slots";
import { keyOf, LIST_KEYS, type ListKey, type StudioChanges } from "@/lib/studio-changes";
import { validateStudentFields } from "@/lib/students";
import { validateProfessional } from "@/lib/team";
import type {
  Appointment,
  BlockedPeriod,
  Booking,
  Plan,
  Professional,
  QueueEntry,
  Service,
  Standing,
  Student,
  StudioSettings,
} from "@/types/pilates";

/**
 * Zod schemas for what the Server Actions receive. Everything arrives as
 * `unknown`, because the browser can send anything: first the shape and the size
 * limits (the schemas, used with `safeParse`), then the same rules the screen
 * applies (the screen's own functions), so a forged request cannot save what the
 * screen would never produce. Only the server imports this file, so the browser
 * never loads zod.
 *
 * Each check takes `saved`, the row as the screen loaded it (the batch's
 * `before`), already checked for shape. Rows saved by earlier versions may break
 * today's rules: a field that already did is still accepted while it does not
 * change (or, for sizes, does not grow). New rows follow today's rules.
 */

const text = (max: number = LEGACY_LIMITS.longText) => z.string().max(max);
const idSchema = z.string().min(1).max(LIMITS.shortText);
const dateSchema = z.string().refine(isValidDateKey);
const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const amountSchema = z.number().min(0).max(LIMITS.amount);
/** Money in a `numeric(12, 2)` column: a third decimal would come back different from what the screen has. */
const centsSchema = amountSchema.refine(hasCents);
const intIn = (min: number, max: number) => z.number().int().min(min).max(max);

const BUSINESS_TYPES = ["pilates", "personal", "tutor", "psychology", "barber", "manicure", "salon"] as const;

const settingsShape = z.object({
  businessType: z.enum(BUSINESS_TYPES).nullable(),
  // opcional só para uma aba aberta antes do campo existir (a mesclagem mantém o salvo)
  agenda: z.enum(["grid", "service"]).optional(),
  sessionMinutes: intIn(1, 600),
  breakMinutes: intIn(0, 600),
  capacity: intIn(1, 1000),
  timeZone: text(64).optional(),
});

const planShape = z.object({
  id: idSchema,
  name: text(LIMITS.shortText),
  weeklyClasses: intIn(0, 100),
  amount: amountSchema,
  club: z.object({ serviceId: idSchema, visits: z.number() }).optional(),
});

/** The pause inside a service; `validateGap` checks it against the duration. */
const gapSchema = z.object({ after: z.number(), minutes: z.number() });

const serviceShape = z.object({
  id: idSchema,
  name: text(LIMITS.shortText),
  minutes: z.number(),
  price: amountSchema,
  gap: gapSchema.optional(),
  returnDays: z.number().optional(),
});

const timeSchema = z.string().refine(isValidTime);

const professionalShape = z.object({
  id: idSchema,
  name: text(LIMITS.shortText),
  weekdays: z
    .array(intIn(0, 6))
    .max(7)
    .refine((days) => new Set(days).size === days.length),
  start: timeSchema,
  end: timeSchema,
  pause: z.object({ start: timeSchema, end: timeSchema }).nullable(),
  commission: z.number().optional(),
});

const standingShape = z.object({
  // o id de cada dia leva a data no fim (`occurrenceId`) e também precisa caber em `idSchema`
  id: z.string().min(1).max(LIMITS.shortText - 11),
  studentId: idSchema,
  professionalId: idSchema,
  serviceId: idSchema,
  minutes: z.number(),
  gap: gapSchema.optional(),
  weekday: intIn(0, 6),
  start: timeSchema,
  since: dateSchema,
});

const queueShape = z.object({
  id: idSchema,
  date: dateSchema,
  arrived: z.number(),
  serviceId: idSchema,
  professionalId: idSchema.nullable(),
  studentId: idSchema.nullable(),
  guestName: text(LIMITS.shortText).nullable(),
});

const slotShape = z.object({
  id: idSchema,
  weekday: intIn(0, 6),
  startTime: timeSchema,
});

const studentShape = z.object({
  id: idSchema,
  name: text(LIMITS.shortText),
  phone: text(LIMITS.phone),
  birthDate: dateSchema.nullable(),
  startedAt: dateSchema,
  active: z.boolean(),
  // opcional só para uma aba aberta antes do campo existir (a mesclagem mantém o salvo)
  pauses: z.array(z.object({ from: dateSchema, to: dateSchema.nullable() })).max(LIMITS.pauses).optional(),
  slotIds: z.array(idSchema).max(LIMITS.slotsPerStudent),
  health: z.object({
    injuries: text(),
    surgeries: text(),
    restrictions: text(),
    medicalClearance: z.boolean(),
    emergencyContact: text(LIMITS.shortText),
  }),
  // opcional só para uma aba aberta antes do campo existir (a mesclagem mantém o salvo)
  healthConsentAt: dateSchema.nullable().optional(),
  attention: text(),
  goals: text(),
  evolution: z
    .array(z.object({ id: idSchema, date: dateSchema, text: text(LEGACY_LIMITS.noteText) }))
    .max(LEGACY_LIMITS.evolutionNotes),
  monthlyFee: z
    .object({ planId: idSchema.nullable(), customAmount: amountSchema.nullable(), dueDay: intIn(1, 31) })
    .refine((fee) => fee.planId !== null || fee.customAmount !== null)
    .nullable(),
});

const statusSchema = z.enum(["scheduled", "present", "absent", "cancelled"]);

const bookingShape = z.object({
  id: idSchema,
  slotId: idSchema,
  date: dateSchema,
  kind: z.enum(["regular", "makeup", "trial"]),
  status: statusSchema,
  studentId: idSchema.nullable(),
  guestName: text(LIMITS.shortText).nullable(),
});

const appointmentShape = z.object({
  id: idSchema,
  date: dateSchema,
  start: timeSchema,
  minutes: z.number(),
  professionalId: idSchema,
  serviceId: idSchema,
  serviceName: text(LIMITS.shortText),
  price: centsSchema,
  studentId: idSchema.nullable(),
  guestName: text(LIMITS.shortText).nullable(),
  status: statusSchema,
  standingId: idSchema.nullable(),
  gap: gapSchema.optional(),
  payment: z
    .object({
      method: z.enum(["pix", "card", "cash", "club"]),
      amount: amountSchema,
      paidAt: dateSchema,
      commission: z.number(),
    })
    .optional(),
});

const blockedShape = z.object({
  id: idSchema,
  startDate: dateSchema,
  endDate: dateSchema,
  reason: text(LIMITS.shortText),
});

const paymentKeyShape = z.object({ studentId: idSchema, month: monthSchema });

const paymentShape = paymentKeyShape.extend({
  paid: z.boolean(),
  paidAt: dateSchema.nullable(),
  amount: centsSchema,
});

const fits = (schema: z.ZodType, value: unknown) => schema.safeParse(value).success;

const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export const isSettings = (v: unknown, saved?: unknown): boolean =>
  fits(settingsShape, v) &&
  validateSettingsRanges(v as StudioSettings, saved as StudioSettings | undefined) === null;

export const isPlan = (v: unknown, saved?: unknown): boolean =>
  fits(planShape, v) && validatePlanFields(v as Plan, saved as Plan | undefined) === null;

export const isService = (v: unknown): boolean =>
  fits(serviceShape, v) && validateServiceFields(v as Service) === null;

export const isProfessional = (v: unknown): boolean =>
  fits(professionalShape, v) && validateProfessional(v as Professional) === null;

export const isAppointment = (v: unknown): boolean =>
  fits(appointmentShape, v) && validateAppointment(v as Appointment) === null;

export const isStanding = (v: unknown): boolean =>
  fits(standingShape, v) && validateStanding(v as Standing) === null;

export const isQueueEntry = (v: unknown): boolean =>
  fits(queueShape, v) && validateQueueEntry(v as QueueEntry) === null;

export const isSlot = (v: unknown): boolean => fits(slotShape, v);

export const isStudent = (v: unknown, saved?: unknown): boolean =>
  fits(studentShape, v) && validateStudentFields(v as Student, saved as Student | undefined) === null;

/** A student's booking points to the student; a trial carries the guest's name. */
const coherentBooking = (b: Booking) =>
  b.kind === "trial"
    ? b.studentId === null && b.guestName !== null && validateGuestName(b.guestName) === null
    : b.studentId !== null && b.guestName === null;
const whoComes = (b: Booking) => [b.kind, b.studentId, b.guestName];

export const isBooking = (v: unknown, saved?: unknown): boolean =>
  fits(bookingShape, v) &&
  (coherentBooking(v as Booking) ||
    (saved !== undefined && sameValue(whoComes(v as Booking), whoComes(saved as Booking))));

const range = (b: BlockedPeriod) => [b.startDate, b.endDate];

export const isBlocked = (v: unknown, saved?: unknown): boolean => {
  if (!fits(blockedShape, v)) return false;
  const b = v as BlockedPeriod;
  return (
    validateBlockedPeriod(b.startDate, b.endDate) === null ||
    (saved !== undefined && sameValue(range(b), range(saved as BlockedPeriod)))
  );
};

export const isPayment = (v: unknown): boolean => fits(paymentShape, v);

export const isPaymentKey = (v: unknown): boolean => fits(paymentKeyShape, v);

export const isIdValue = (v: unknown): boolean => fits(idSchema, v);

/**
 * Only the shape of a row as it was saved (the batch's `before`): it may come
 * from an earlier version, with rules that did not exist then.
 */
export const SHAPE_GUARDS = {
  plans: (v: unknown) => isPlan(v, v),
  slots: isSlot,
  students: (v: unknown) => isStudent(v, v),
  bookings: (v: unknown) => isBooking(v, v),
  blockedPeriods: (v: unknown) => isBlocked(v, v),
  payments: isPayment,
  services: isService,
  professionals: isProfessional,
  appointments: isAppointment,
  standings: isStanding,
  queue: isQueueEntry,
} as const;

export const isSavedSettings = (v: unknown): boolean => isSettings(v, v);

const UPSERT_GUARDS: Record<ListKey, (value: unknown, saved?: unknown) => boolean> = {
  plans: isPlan,
  slots: isSlot,
  students: isStudent,
  bookings: isBooking,
  blockedPeriods: isBlocked,
  payments: isPayment,
  services: isService,
  professionals: isProfessional,
  appointments: isAppointment,
  standings: isStanding,
  queue: isQueueEntry,
};

const recordShape = z.record(z.string(), z.unknown());
const changesShape = z.object({
  upsert: recordShape,
  remove: recordShape,
  before: recordShape,
  settings: z.unknown().optional(),
});

/**
 * Lists created after the app was live: a tab opened before them sends a batch
 * without the key, and its save still has to go through.
 */
const LATER_LISTS: ReadonlySet<ListKey> = new Set(["services", "professionals", "appointments", "standings", "queue"]);

const withLaterLists = (lists: Record<string, unknown>) => ({
  ...Object.fromEntries([...LATER_LISTS].map((list) => [list, []])),
  ...lists,
});

/**
 * Reads changes that arrived from the browser. Returns `null` when anything
 * is malformed or the batch is too large; nothing is saved in that case.
 *
 * Each edited row is checked against how it was (`before`): a row saved by an
 * earlier version may break today's rules in a field this edit does not touch.
 */
export const parseChanges = (input: unknown): StudioChanges | null => {
  const parsed = changesShape.safeParse(input);
  if (!parsed.success) return null;
  const { settings } = parsed.data;
  const upsert: Record<string, unknown> = withLaterLists(parsed.data.upsert);
  const remove: Record<string, unknown> = withLaterLists(parsed.data.remove);
  const before: Record<string, unknown> = withLaterLists(parsed.data.before);
  if ((before.settings === undefined) !== (settings === undefined)) return null;
  if (before.settings !== undefined && !isSavedSettings(before.settings)) return null;
  if (settings !== undefined && !isSettings(settings, before.settings)) return null;
  let total = 0;
  for (const list of LIST_KEYS) {
    const added = upsert[list];
    const gone = remove[list];
    const old = before[list];
    if (!Array.isArray(added) || !Array.isArray(gone) || !Array.isArray(old)) return null;
    total += added.length + gone.length;
    if (total > LIMITS.recordsPerSave) return null;
    if (old.length > added.length + gone.length) return null;
    if (!old.every(SHAPE_GUARDS[list])) return null;
    const saved = new Map(old.map((row) => [keyOf(list, row), row]));
    if (!added.every((row) => fits(recordShape, row) && UPSERT_GUARDS[list](row, saved.get(keyOf(list, row))))) return null;
    if (!gone.every(list === "payments" ? isPaymentKey : isIdValue)) return null;
  }
  return { ...parsed.data, upsert, remove, before } as unknown as StudioChanges;
};
