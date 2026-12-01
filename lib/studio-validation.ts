import { isValidDateKey } from "@/lib/dates";
import { LIMITS } from "@/lib/limits";
import { validatePlanFields } from "@/lib/plans";
import { validateBlockedPeriod, validateGuestName } from "@/lib/schedule";
import { validateSettingsRanges } from "@/lib/settings";
import { isValidTime } from "@/lib/slots";
import { validateStudentFields } from "@/lib/students";
import type { Plan, Student } from "@/types/pilates";

/**
 * Checks for each record of the studio. They read `unknown`, because the
 * Server Actions accept anything from the browser: first the shape and the size
 * limits, then the same rules the screen applies (the screen's own functions),
 * so a forged request cannot save what the screen would never produce.
 */

export { LIMITS };

type Rec = Record<string, unknown>;

export const isRec = (value: unknown): value is Rec =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isStr = (value: unknown, max: number = LIMITS.longText): value is string =>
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

export const isSettings = (v: unknown): boolean =>
  isRec(v) &&
  (v.businessType === null || isOneOf(v.businessType, BUSINESS_TYPES)) &&
  isIntIn(v.sessionMinutes, 1, 600) &&
  isIntIn(v.breakMinutes, 0, 600) &&
  isIntIn(v.capacity, 1, 1000) &&
  validateSettingsRanges(v as { sessionMinutes: number; breakMinutes: number; capacity: number }) === null;

export const isPlan = (v: unknown): boolean =>
  isRec(v) &&
  isId(v.id) &&
  isStr(v.name, LIMITS.shortText) &&
  isIntIn(v.weeklyClasses, 0, 100) &&
  isAmount(v.amount) &&
  validatePlanFields(v as Plan) === null;

export const isSlot = (v: unknown): boolean =>
  isRec(v) &&
  isId(v.id) &&
  isIntIn(v.weekday, 0, 6) &&
  typeof v.startTime === "string" &&
  isValidTime(v.startTime);

export const isStudent = (v: unknown): boolean => {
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
    v.evolution.length <= LIMITS.evolutionNotes &&
    v.evolution.every((n) => isRec(n) && isId(n.id) && isDate(n.date) && isStr(n.text, LIMITS.noteText)) &&
    (fee === null ||
      (isRec(fee) &&
        isNullableId(fee.planId) &&
        (fee.customAmount === null || isAmount(fee.customAmount)) &&
        (fee.planId !== null || fee.customAmount !== null) &&
        isIntIn(fee.dueDay, 1, 31))) &&
    validateStudentFields(v as Student) === null
  );
};

export const isBooking = (v: unknown): boolean =>
  isRec(v) &&
  isId(v.id) &&
  isId(v.slotId) &&
  isDate(v.date) &&
  isOneOf(v.kind, ["regular", "makeup", "trial"]) &&
  isOneOf(v.status, ["scheduled", "present", "absent", "cancelled"]) &&
  isNullableId(v.studentId) &&
  (v.guestName === null || isStr(v.guestName, LIMITS.shortText)) &&
  // a student's booking points to the student; a trial carries the guest's name
  (v.kind === "trial"
    ? v.studentId === null && typeof v.guestName === "string" && validateGuestName(v.guestName) === null
    : v.studentId !== null && v.guestName === null);

export const isBlocked = (v: unknown): boolean =>
  isRec(v) &&
  isId(v.id) &&
  isDate(v.startDate) &&
  isDate(v.endDate) &&
  isStr(v.reason, LIMITS.shortText) &&
  validateBlockedPeriod(v.startDate as string, v.endDate as string) === null;

export const isPayment = (v: unknown): boolean =>
  isRec(v) &&
  isId(v.studentId) &&
  isMonth(v.month) &&
  typeof v.paid === "boolean" &&
  isNullableDate(v.paidAt) &&
  isAmount(v.amount);

export const isPaymentKey = (v: unknown): boolean => isRec(v) && isId(v.studentId) && isMonth(v.month);

export const isIdValue = isId;
