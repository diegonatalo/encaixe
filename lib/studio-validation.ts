import { isValidDateKey } from "@/lib/dates";
import { LEGACY_LIMITS, LIMITS } from "@/lib/limits";
import { validatePlanFields } from "@/lib/plans";
import { validateBlockedPeriod, validateGuestName } from "@/lib/schedule";
import { validateSettingsRanges } from "@/lib/settings";
import { isValidTime } from "@/lib/slots";
import { validateStudentFields } from "@/lib/students";
import type { BlockedPeriod, Booking, Plan, Student, StudioSettings } from "@/types/pilates";

/**
 * Checks for each record of the studio. They read `unknown`, because the
 * Server Actions accept anything from the browser: first the shape and the size
 * limits, then the same rules the screen applies (the screen's own functions),
 * so a forged request cannot save what the screen would never produce.
 *
 * Each check takes `saved`, the row as the screen loaded it (the batch's
 * `before`), already checked for shape. Rows saved by earlier versions may break
 * today's rules: a field that already did is still accepted while it does not
 * change (or, for sizes, does not grow). New rows follow today's rules.
 */

export { LIMITS };

type Rec = Record<string, unknown>;

export const isRec = (value: unknown): value is Rec =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isStr = (value: unknown, max: number = LEGACY_LIMITS.longText): value is string =>
  typeof value === "string" && value.length <= max;
const isId = (value: unknown): value is string => isStr(value, LIMITS.shortText) && value.length > 0;
const isNullableId = (value: unknown): boolean => value === null || isId(value);
const isDate = (value: unknown): boolean => typeof value === "string" && isValidDateKey(value);
const isNullableDate = (value: unknown): boolean => value === null || isDate(value);
const isMonth = (value: unknown): boolean => typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
const isAmount = (value: unknown): boolean =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= LIMITS.amount;
const isIntIn = (value: unknown, min: number, max: number): boolean =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
const isOneOf = (value: unknown, options: readonly string[]): boolean =>
  typeof value === "string" && options.includes(value);

const BUSINESS_TYPES = ["pilates", "personal", "tutor", "psychology", "barber"];

const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export const isSettings = (v: unknown, saved?: unknown): boolean =>
  isRec(v) &&
  (v.businessType === null || isOneOf(v.businessType, BUSINESS_TYPES)) &&
  isIntIn(v.sessionMinutes, 1, 600) &&
  isIntIn(v.breakMinutes, 0, 600) &&
  isIntIn(v.capacity, 1, 1000) &&
  (v.timeZone === undefined || isStr(v.timeZone, 64)) &&
  validateSettingsRanges(v as StudioSettings, saved as StudioSettings | undefined) === null;

export const isPlan = (v: unknown, saved?: unknown): boolean =>
  isRec(v) &&
  isId(v.id) &&
  isStr(v.name, LIMITS.shortText) &&
  isIntIn(v.weeklyClasses, 0, 100) &&
  isAmount(v.amount) &&
  validatePlanFields(v as Plan, saved as Plan | undefined) === null;

export const isSlot = (v: unknown): boolean =>
  isRec(v) &&
  isId(v.id) &&
  isIntIn(v.weekday, 0, 6) &&
  typeof v.startTime === "string" &&
  isValidTime(v.startTime);

export const isStudent = (v: unknown, saved?: unknown): boolean => {
  if (!isRec(v)) return false;
  const health = v.health;
  const fee = v.monthlyFee;
  return (
    isId(v.id) &&
    isStr(v.name, LIMITS.shortText) &&
    isStr(v.phone, LIMITS.phone) &&
    isNullableDate(v.birthDate) &&
    isDate(v.startedAt) &&
    typeof v.active === "boolean" &&
    Array.isArray(v.slotIds) &&
    v.slotIds.length <= LIMITS.slotsPerStudent &&
    v.slotIds.every(isId) &&
    isRec(health) &&
    isStr(health.injuries) &&
    isStr(health.surgeries) &&
    isStr(health.restrictions) &&
    typeof health.medicalClearance === "boolean" &&
    isStr(health.emergencyContact, LIMITS.shortText) &&
    isStr(v.attention) &&
    isStr(v.goals) &&
    Array.isArray(v.evolution) &&
    v.evolution.length <= LEGACY_LIMITS.evolutionNotes &&
    v.evolution.every(
      (n) => isRec(n) && isId(n.id) && isDate(n.date) && isStr(n.text, LEGACY_LIMITS.noteText),
    ) &&
    (fee === null ||
      (isRec(fee) &&
        isNullableId(fee.planId) &&
        (fee.customAmount === null || isAmount(fee.customAmount)) &&
        (fee.planId !== null || fee.customAmount !== null) &&
        isIntIn(fee.dueDay, 1, 31))) &&
    validateStudentFields(v as Student, saved as Student | undefined) === null
  );
};

/** A student's booking points to the student; a trial carries the guest's name. */
const coherentBooking = (b: Booking) =>
  b.kind === "trial"
    ? b.studentId === null && b.guestName !== null && validateGuestName(b.guestName) === null
    : b.studentId !== null && b.guestName === null;
const whoComes = (b: Booking) => [b.kind, b.studentId, b.guestName];

export const isBooking = (v: unknown, saved?: unknown): boolean =>
  isRec(v) &&
  isId(v.id) &&
  isId(v.slotId) &&
  isDate(v.date) &&
  isOneOf(v.kind, ["regular", "makeup", "trial"]) &&
  isOneOf(v.status, ["scheduled", "present", "absent", "cancelled"]) &&
  isNullableId(v.studentId) &&
  (v.guestName === null || isStr(v.guestName, LIMITS.shortText)) &&
  (coherentBooking(v as Booking) ||
    (saved !== undefined && sameValue(whoComes(v as Booking), whoComes(saved as Booking))));

const range = (b: BlockedPeriod) => [b.startDate, b.endDate];

export const isBlocked = (v: unknown, saved?: unknown): boolean =>
  isRec(v) &&
  isId(v.id) &&
  isDate(v.startDate) &&
  isDate(v.endDate) &&
  isStr(v.reason, LIMITS.shortText) &&
  (validateBlockedPeriod(v.startDate as string, v.endDate as string) === null ||
    (saved !== undefined && sameValue(range(v as BlockedPeriod), range(saved as BlockedPeriod))));

export const isPayment = (v: unknown): boolean =>
  isRec(v) &&
  isId(v.studentId) &&
  isMonth(v.month) &&
  typeof v.paid === "boolean" &&
  isNullableDate(v.paidAt) &&
  isAmount(v.amount);

export const isPaymentKey = (v: unknown): boolean => isRec(v) && isId(v.studentId) && isMonth(v.month);

export const isIdValue = isId;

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
} as const;

export const isSavedSettings = (v: unknown): boolean => isSettings(v, v);
