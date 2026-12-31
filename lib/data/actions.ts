"use server";

import { and, between, count, eq, gte, inArray, like, or, sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { consumeRateLimit } from "@/lib/account-rate-limit";
import { exceedsCapacity, isEmptyTouch, touchedBy, type CapacityData, type CapacityTouch } from "@/lib/capacity";
import { doubleBooked, upcomingOf, withoutStanding, type BusyData } from "@/lib/appointments";
import { DEFAULT_SETTINGS } from "@/lib/constants";
import { clubTouchOf, exceedsClub, type ClubTouch } from "@/lib/cash";
import { addDays, todayKey } from "@/lib/dates";
import { db } from "@/lib/db";
import {
  appointments,
  blockedPeriods,
  bookings,
  payments,
  plans,
  professionals,
  services,
  slots,
  standings,
  queue,
  students,
  studioSettings,
} from "@/lib/db/schema";
import { ACCOUNT_LIMITS, exceedsAccountLimits, SAVE_RATE, saveLimitKey, yearsOf, type AccountCounts } from "@/lib/limits";
import { exitOf, latestExit } from "@/lib/pauses";
import { dueDateOf } from "@/lib/payments";
import { getCurrentUser } from "@/lib/session";
import { newReferences } from "@/lib/references";
import { removeBookingsOfBlockedPeriod, removeBookingsOfSlotsLeft, removeUpcomingBookingsOfSlot } from "@/lib/schedule";
import { overlappingPairs } from "@/lib/settings";
import { mergeStudent } from "@/lib/student-merge";
import { same } from "@/lib/three-way";
import { isAppointment, isProfessional, isService, isStanding, parseChanges } from "@/lib/schema";
import { paymentKey, type StudioChanges, type StudioState } from "@/lib/studio-changes";
import { breaksPlans, mergeBookings, mergePayment, mergeRows, mergeSettings } from "@/lib/studio-merge";
import type { SaveResult } from "@/lib/studio-store";
import type { Appointment, BlockedPeriod, Booking, DateKey, Student } from "@/types/pilates";
import { loadStudio } from "./queries";
import {
  appointmentFromRow,
  appointmentToRow,
  blockedFromRow,
  blockedToRow,
  bookingFromRow,
  bookingToRow,
  paymentFromRow,
  paymentToRow,
  planFromRow,
  planToRow,
  professionalFromRow,
  professionalToRow,
  serviceFromRow,
  serviceToRow,
  settingsFromRow,
  settingsToRow,
  slotFromRow,
  slotToRow,
  standingFromRow,
  standingToRow,
  queueFromRow,
  queueToRow,
  studentFromRow,
  studentToRow,
} from "./rows";

/*
 * Server Actions are public endpoints: each one checks the session again and
 * validates what arrived as `unknown`. Every write is limited to the rows of
 * the signed-in account (user_id).
 *
 * The first argument is the account the screen was loaded for. It grants nothing:
 * it only makes the action refuse when another account signed in on another tab,
 * instead of writing one person's data into the other's account.
 */

/** The signed-in account, or `null` when it is not (or no longer) the one of the screen. */
async function ownerId(owner: unknown) {
  const user = await getCurrentUser();
  return user && user.id === owner ? user.id : null;
}

/** Postgres accepts up to 65535 parameters per query; big restores go in chunks. */
const CHUNK = 500;
const chunks = <T>(list: T[]) =>
  Array.from({ length: Math.ceil(list.length / CHUNK) }, (_, i) => list.slice(i * CHUNK, (i + 1) * CHUNK));

/** Sets every column except the key, for `onConflictDoUpdate`. */
const excluded = (table: PgTable, columns: string[]) =>
  Object.fromEntries(columns.map((c) => [c, sql.raw(`excluded."${(table as unknown as Record<string, { name: string }>)[c].name}"`)]));

class ConflictError extends Error {}
/** The batch would leave a session above capacity or a student without credit. */
class FullError extends Error {}
/** The batch would add records past one of the account caps (`ACCOUNT_LIMITS`). */
class LimitError extends Error {}
/** The batch breaks a rule that depends on today's date in the studio's time zone. */
class InvalidError extends Error {}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const orConflict = <T>(value: T | null): T => {
  if (value === null) throw new ConflictError();
  return value;
};

/** The settings row stays locked, so one account's saves go one at a time. */
async function lockAccount(tx: Tx, userId: string) {
  const [row] = await tx.select().from(studioSettings).where(eq(studioSettings.userId, userId)).for("update");
  return row;
}

/**
 * The other edited rows, on top of what other devices saved. Each kind is read
 * only when the batch changes it.
 */
async function mergeOthers(tx: Tx, userId: string, { upsert, before }: StudioChanges) {
  const merged = { ...upsert };
  if (upsert.plans.length) {
    const saved = await tx.select().from(plans).where(eq(plans.userId, userId));
    merged.plans = orConflict(mergeRows(upsert.plans, before.plans, saved.map(planFromRow), (p) => p.id));
  }
  if (upsert.services.length) {
    const saved = await tx.select().from(services).where(eq(services.userId, userId));
    merged.services = orConflict(mergeRows(upsert.services, before.services, saved.map(serviceFromRow), (s) => s.id));
    // shorter on one device and with a longer pause on the other: the pause no longer fits
    if (!merged.services.every(isService)) throw new ConflictError();
  }
  if (upsert.professionals.length) {
    const saved = await tx.select().from(professionals).where(eq(professionals.userId, userId));
    merged.professionals = orConflict(
      mergeRows(upsert.professionals, before.professionals, saved.map(professionalFromRow), (p) => p.id),
    );
    // the start changed on one device and the end on the other can make a day that ends before it starts
    if (!merged.professionals.every(isProfessional)) throw new ConflictError();
  }
  if (upsert.standings.length) {
    const saved = await tx.select().from(standings).where(eq(standings.userId, userId));
    merged.standings = orConflict(mergeRows(upsert.standings, before.standings, saved.map(standingFromRow), (s) => s.id));
    if (!merged.standings.every(isStanding)) throw new ConflictError();
  }
  if (upsert.queue.length) {
    const saved = await tx.select().from(queue).where(eq(queue.userId, userId));
    merged.queue = orConflict(mergeRows(upsert.queue, before.queue, saved.map(queueFromRow), (q) => q.id));
  }
  if (upsert.appointments.length) {
    const saved = [];
    for (const part of chunks(upsert.appointments.map((a) => a.id)))
      saved.push(
        ...(await tx.select().from(appointments).where(and(eq(appointments.userId, userId), inArray(appointments.id, part)))),
      );
    merged.appointments = orConflict(
      mergeRows(upsert.appointments, before.appointments, saved.map(appointmentFromRow), (a) => a.id),
    );
    if (!merged.appointments.every(isAppointment)) throw new ConflictError();
  }
  if (upsert.slots.length) {
    const saved = await tx.select().from(slots).where(eq(slots.userId, userId));
    merged.slots = orConflict(mergeRows(upsert.slots, before.slots, saved.map(slotFromRow), (s) => s.id));
  }
  if (upsert.blockedPeriods.length) {
    const saved = await tx.select().from(blockedPeriods).where(eq(blockedPeriods.userId, userId));
    merged.blockedPeriods = orConflict(
      mergeRows(upsert.blockedPeriods, before.blockedPeriods, saved.map(blockedFromRow), (b) => b.id),
    );
  }
  if (upsert.bookings.length) {
    const dates = [...new Set([...upsert.bookings, ...before.bookings].map((b) => b.date))];
    const saved = [];
    for (const part of chunks(dates))
      saved.push(...(await tx.select().from(bookings).where(and(eq(bookings.userId, userId), inArray(bookings.date, part)))));
    merged.bookings = orConflict(mergeBookings(upsert.bookings, before.bookings, saved.map(bookingFromRow)));
  }
  if (upsert.payments.length) {
    const months = [...new Set(upsert.payments.map((p) => p.month))];
    const saved = [];
    for (const part of chunks(months))
      saved.push(...(await tx.select().from(payments).where(and(eq(payments.userId, userId), inArray(payments.month, part)))));
    merged.payments = orConflict(
      mergeRows(upsert.payments, before.payments, saved.map(paymentFromRow), paymentKey, mergePayment),
    );
  }
  return merged;
}

/**
 * The records to write, on top of what other devices saved. The rows stay
 * locked until the transaction ends, so nothing changes between read and write.
 */
async function mergeStudents(tx: Tx, userId: string, edited: Student[], bases: Student[]) {
  const baseById = new Map(bases.map((s) => [s.id, s]));
  const savedById = new Map<string, Student>();
  for (const part of chunks(edited.map((s) => s.id))) {
    const rows = await tx
      .select()
      .from(students)
      .where(and(eq(students.userId, userId), inArray(students.id, part)))
      .orderBy(students.id)
      .for("update");
    for (const row of rows) savedById.set(row.id, studentFromRow(row));
  }
  return edited.map((next) => {
    const merged = mergeStudent(baseById.get(next.id), next, savedById.get(next.id));
    if (!merged) throw new ConflictError();
    return merged;
  });
}

/**
 * What the capacity check needs, as saved right now inside the transaction: who
 * holds a fixed seat (only the columns that say it, never the health texts or the
 * evolution notes), the bookings of the touched dates, the ones to come in the
 * touched fixed slots and those of the students who got a makeup (their credits),
 * the blocked periods, the grid and the capacity. The records are read only when
 * the batch touches a session or a fixed slot.
 */
async function loadCapacityData(tx: Tx, userId: string, touch: CapacityTouch, today: DateKey): Promise<CapacityData> {
  const dates = [...new Set(touch.sessions.map((s) => s.date))];
  const bookingRows = [];
  for (const part of chunks(dates))
    bookingRows.push(...(await tx.select().from(bookings).where(and(eq(bookings.userId, userId), inArray(bookings.date, part)))));
  for (const part of chunks(touch.slotIds))
    bookingRows.push(
      ...(await tx
        .select()
        .from(bookings)
        .where(and(eq(bookings.userId, userId), inArray(bookings.slotId, part), gte(bookings.date, today)))),
    );
  for (const part of chunks(touch.creditStudentIds))
    bookingRows.push(
      ...(await tx.select().from(bookings).where(and(eq(bookings.userId, userId), inArray(bookings.studentId, part)))),
    );
  const [studentRows, periodRows, slotRows, [settingsRow]] = [
    touch.sessions.length || touch.slotIds.length
      ? await tx
          .select({
            id: students.id,
            active: students.active,
            slotIds: students.slotIds,
            startedAt: students.startedAt,
          })
          .from(students)
          .where(eq(students.userId, userId))
      : [],
    await tx.select().from(blockedPeriods).where(eq(blockedPeriods.userId, userId)),
    await tx.select().from(slots).where(eq(slots.userId, userId)),
    await tx.select().from(studioSettings).where(eq(studioSettings.userId, userId)),
  ];
  const unique = new Map(bookingRows.map((row) => [row.id, bookingFromRow(row)]));
  return {
    students: studentRows,
    bookings: [...unique.values()],
    blockedPeriods: periodRows.map(blockedFromRow),
    slots: slotRows.map(slotFromRow),
    capacity: settingsRow ? settingsFromRow(settingsRow).capacity : DEFAULT_SETTINGS.capacity,
    today,
  };
}

/** The tables whose rows are counted as a whole, one per id. */
type OwnedTable =
  | typeof plans
  | typeof slots
  | typeof students
  | typeof blockedPeriods
  | typeof services
  | typeof professionals
  | typeof standings
  | typeof queue;

/** Whether the account already holds anything that belongs to one of the two agendas. */
async function hasRecords(tx: Tx, userId: string): Promise<boolean> {
  for (const table of [slots, students, services, professionals, appointments, standings, queue]) {
    const [row] = await tx.select({ n: count() }).from(table).where(eq(table.userId, userId));
    if (Number(row?.n ?? 0) > 0) return true;
  }
  return false;
}

type AgendaTouch = {
  /** The days whose visits changed. */
  dates: DateKey[];
  /** From when every visit matters: a weekly client starts, or one who left is back. */
  from: DateKey | null;
};

/** What this batch can make overlap in the agenda by service, or `null` when nothing. */
const agendaTouchOf = (
  { before, remove }: StudioChanges,
  upsert: StudioChanges["upsert"],
  editedStudents: Student[],
  today: DateKey,
): AgendaTouch | null => {
  // taking back a "cancelled" day deletes its row: the weekly client takes the time again
  const removed = before.appointments.filter((a) => remove.appointments.includes(a.id));
  const dates = [...new Set([...upsert.appointments, ...before.appointments, ...removed].map((a) => a.date))];
  const wasActive = new Map(before.students.map((s) => [s.id, s.active]));
  const back = editedStudents.some((s) => s.active && wasActive.get(s.id) === false);
  const starts = [...upsert.standings.map((s) => s.since), ...(back ? [today] : [])].sort();
  return dates.length || starts.length ? { dates, from: starts[0] ?? null } : null;
};

/** The visits, weekly clients and who is active, as saved right now inside the transaction. */
async function loadBusy(tx: Tx, userId: string, { dates, from }: AgendaTouch): Promise<BusyData> {
  const rows = [];
  for (const part of chunks(dates))
    rows.push(...(await tx.select().from(appointments).where(and(eq(appointments.userId, userId), inArray(appointments.date, part)))));
  if (from)
    rows.push(...(await tx.select().from(appointments).where(and(eq(appointments.userId, userId), gte(appointments.date, from)))));
  return {
    appointments: [...new Map(rows.map((row) => [row.id, appointmentFromRow(row)])).values()],
    standings: (await tx.select().from(standings).where(eq(standings.userId, userId))).map(standingFromRow),
    students: await tx.select({ id: students.id, active: students.active }).from(students).where(eq(students.userId, userId)),
  };
}

/** The visits of these clients in the months whose club the batch uses, as saved right now inside the transaction. */
async function loadClubVisits(tx: Tx, userId: string, touch: ClubTouch): Promise<Appointment[]> {
  const months = touch.map((t) => t.month).sort();
  const rows = [];
  for (const part of chunks([...new Set(touch.map((t) => t.studentId))]))
    rows.push(
      ...(await tx
        .select()
        .from(appointments)
        .where(
          and(
            eq(appointments.userId, userId),
            inArray(appointments.studentId, part),
            between(appointments.date, `${months[0]}-01`, dueDateOf(months[months.length - 1], 31)),
          ),
        )),
    );
  return rows.map(appointmentFromRow);
}

/**
 * The screen only takes an exit date up to today: the client leaves the agenda at once, and
 * a later date would keep charging. One day of slack, for a device with its clock ahead at
 * midnight. An exit that was already saved like that is still accepted.
 */
const setsFutureExit = (edited: Student[], bases: Student[], today: DateKey): boolean => {
  const saved = new Map(bases.map((s) => [s.id, s]));
  return edited.some((student) => {
    // a tab opened before the field existed sends the record without it
    const exit = student.pauses ? exitOf(student) : null;
    if (student.active || exit === null || exit <= latestExit(student, addDays(today, 1))) return false;
    const base = saved.get(student.id);
    return !base?.pauses || exitOf(base) !== exit;
  });
};

/**
 * The screen refuses to delete a professional with visits to come and a service of a
 * weekly client or a club; another device may have added one since it loaded.
 */
async function leavesOrphans(tx: Tx, userId: string, { professionals: team, services: gone }: StudioChanges["remove"], today: DateKey) {
  if (!team.length && !gone.length) return false;
  const saved = (await tx.select().from(standings).where(eq(standings.userId, userId))).map(standingFromRow);
  if (saved.some((s) => gone.includes(s.serviceId))) return true;
  if (gone.length) {
    const clubs = await tx.select().from(plans).where(eq(plans.userId, userId));
    if (clubs.some((p) => p.club && gone.includes(p.club.serviceId))) return true;
  }
  if (!team.length) return false;
  const rows = await tx.select().from(appointments).where(and(eq(appointments.userId, userId), gte(appointments.date, today)));
  const data = { appointments: rows.map(appointmentFromRow), standings: saved, students: [] };
  return team.some((id) => upcomingOf(id, data, today) > 0);
}

/**
 * How many records the account holds in each table the batch adds to, counted
 * inside the account lock. Only the tables (and years) the batch writes are
 * counted, so an edit-only batch costs one cheap `count(*)` per table.
 */
async function countRecords(tx: Tx, userId: string, upsert: StudioChanges["upsert"]): Promise<AccountCounts> {
  const total = async (table: OwnedTable) => {
    const [row] = await tx.select({ n: count() }).from(table).where(eq(table.userId, userId));
    return Number(row?.n ?? 0);
  };
  const counts: AccountCounts = {};
  if (upsert.students.length) counts.students = await total(students);
  if (upsert.slots.length) counts.slots = await total(slots);
  if (upsert.plans.length) counts.plans = await total(plans);
  if (upsert.services.length) counts.services = await total(services);
  if (upsert.professionals.length) counts.professionals = await total(professionals);
  if (upsert.blockedPeriods.length) counts.blockedPeriods = await total(blockedPeriods);
  if (upsert.bookings.length) {
    counts.bookingsByYear = {};
    for (const year of yearsOf(upsert.bookings.map((b) => b.date))) {
      const [row] = await tx
        .select({ n: count() })
        .from(bookings)
        .where(and(eq(bookings.userId, userId), between(bookings.date, `${year}-01-01`, `${year}-12-31`)));
      counts.bookingsByYear[year] = Number(row?.n ?? 0);
    }
  }
  if (upsert.standings.length) counts.standings = await total(standings);
  if (upsert.queue.length) counts.queue = await total(queue);
  if (upsert.appointments.length) {
    counts.appointmentsByYear = {};
    for (const year of yearsOf(upsert.appointments.map((a) => a.date))) {
      const [row] = await tx
        .select({ n: count() })
        .from(appointments)
        .where(and(eq(appointments.userId, userId), between(appointments.date, `${year}-01-01`, `${year}-12-31`)));
      counts.appointmentsByYear[year] = Number(row?.n ?? 0);
    }
  }
  if (upsert.payments.length) {
    counts.paymentsByYear = {};
    for (const year of yearsOf(upsert.payments.map((p) => p.month))) {
      const [row] = await tx
        .select({ n: count() })
        .from(payments)
        .where(and(eq(payments.userId, userId), like(payments.month, `${year}-%`)));
      counts.paymentsByYear[year] = Number(row?.n ?? 0);
    }
  }
  return counts;
}

/**
 * Deleting what another device edited since this screen loaded it would lose that
 * edit without a word: the batch sends each removed row as it saw it, and the
 * delete only goes ahead if the saved row is still the same (or already gone).
 */
async function removalsAreStale(tx: Tx, userId: string, { remove, before }: StudioChanges): Promise<boolean> {
  const stale = async <T extends { id: string }>(
    table: OwnedTable | typeof bookings | typeof appointments,
    ids: string[],
    bases: T[],
    fromRow: (row: never) => T,
  ) => {
    const baseById = new Map(bases.map((row) => [row.id, row]));
    const checked = ids.filter((id) => baseById.has(id));
    for (const part of chunks(checked)) {
      const rows = await tx
        .select()
        .from(table)
        .where(and(eq(table.userId, userId), inArray(table.id, part)))
        .for("update");
      if (rows.some((row) => !same(baseById.get(row.id), fromRow(row as never)))) return true;
    }
    return false;
  };
  if (await stale(plans, remove.plans, before.plans, planFromRow)) return true;
  if (await stale(services, remove.services, before.services, serviceFromRow)) return true;
  if (await stale(professionals, remove.professionals, before.professionals, professionalFromRow)) return true;
  if (await stale(appointments, remove.appointments, before.appointments, appointmentFromRow)) return true;
  if (await stale(standings, remove.standings, before.standings, standingFromRow)) return true;
  if (await stale(queue, remove.queue, before.queue, queueFromRow)) return true;
  if (await stale(slots, remove.slots, before.slots, slotFromRow)) return true;
  if (await stale(students, remove.students, before.students, studentFromRow)) return true;
  if (await stale(bookings, remove.bookings, before.bookings, bookingFromRow)) return true;
  if (await stale(blockedPeriods, remove.blockedPeriods, before.blockedPeriods, blockedFromRow)) return true;

  const paymentBases = new Map(before.payments.map((p) => [paymentKey(p), p]));
  for (const key of remove.payments) {
    const base = paymentBases.get(paymentKey(key));
    if (!base) continue;
    const [row] = await tx
      .select()
      .from(payments)
      .where(and(eq(payments.userId, userId), eq(payments.studentId, key.studentId), eq(payments.month, key.month)))
      .for("update");
    if (row && !same(base, paymentFromRow(row))) return true;
  }
  return false;
}

type BookingRow = typeof bookings.$inferSelect;

/** Deletes, from these bookings, the ones a rule of the screen (`lib/schedule.ts`) takes out. */
async function removeByRule(tx: Tx, userId: string, found: BookingRow[], rule: (list: Booking[]) => Booking[]) {
  const rows = [...found];
  // the rules look at each student's credits, so they need all of their bookings
  const studentIds = [...new Set(rows.flatMap((row) => (row.studentId ? [row.studentId] : [])))];
  for (const part of chunks(studentIds))
    rows.push(
      ...(await tx.select().from(bookings).where(and(eq(bookings.userId, userId), inArray(bookings.studentId, part)))),
    );
  const saved = [...new Map(rows.map((row) => [row.id, bookingFromRow(row)])).values()];
  const kept = new Set(rule(saved));
  const gone = saved.filter((b) => !kept.has(b)).map((b) => b.id);
  for (const part of chunks(gone))
    await tx.delete(bookings).where(and(eq(bookings.userId, userId), inArray(bookings.id, part)));
}

/** The bookings to come of the deleted slots, with the same rule as on screen. */
async function removeSlotBookings(tx: Tx, userId: string, slotIds: string[], today: DateKey) {
  const rows: BookingRow[] = [];
  for (const part of chunks(slotIds))
    rows.push(
      ...(await tx
        .select()
        .from(bookings)
        .where(and(eq(bookings.userId, userId), inArray(bookings.slotId, part), gte(bookings.date, today)))),
    );
  await removeByRule(tx, userId, rows, (saved) =>
    slotIds.reduce((list, slotId) => removeUpcomingBookingsOfSlot(list, slotId, today), saved),
  );
}

/**
 * A student who left a fixed slot does not keep the credit of a class to come of
 * it. The screen removes the ones it knows; these are the ones another device
 * marked since it loaded.
 */
async function removeBookingsOfLeftSlots(tx: Tx, userId: string, edited: Student[], bases: Student[], today: DateKey) {
  const baseById = new Map(bases.map((s) => [s.id, s]));
  const left = edited.flatMap((student) => {
    const slotIds = (baseById.get(student.id)?.slotIds ?? []).filter((id) => !student.slotIds.includes(id));
    return slotIds.length ? [{ studentId: student.id, slotIds }] : [];
  });
  const rows: BookingRow[] = [];
  for (const part of chunks(left.map((l) => l.studentId)))
    rows.push(
      ...(await tx.select().from(bookings).where(and(eq(bookings.userId, userId), inArray(bookings.studentId, part)))),
    );
  if (rows.length)
    await removeByRule(tx, userId, rows, (saved) =>
      left.reduce((list, l) => removeBookingsOfSlotsLeft(list, l.studentId, l.slotIds, today), saved),
    );
}

/**
 * What a deleted student or slot leaves behind that this screen did not know
 * about (written by another device since it loaded): the student's bookings and
 * payments, the slot in the records' fixed slots and its bookings to come.
 * Without it a booking of nobody keeps a seat, the record counts a slot that no
 * longer exists and a makeup no screen shows holds its credit for good.
 * Past bookings of a deleted slot stay, as on screen: they are the history.
 */
async function removeDependents(tx: Tx, userId: string, remove: StudioChanges["remove"], today: DateKey) {
  for (const part of chunks(remove.students)) {
    await tx.delete(bookings).where(and(eq(bookings.userId, userId), inArray(bookings.studentId, part)));
    await tx.delete(payments).where(and(eq(payments.userId, userId), inArray(payments.studentId, part)));
    await tx.delete(appointments).where(and(eq(appointments.userId, userId), inArray(appointments.studentId, part)));
    await tx.delete(standings).where(and(eq(standings.userId, userId), inArray(standings.studentId, part)));
    await tx.delete(queue).where(and(eq(queue.userId, userId), inArray(queue.studentId, part)));
  }
  for (const part of chunks(remove.standings)) {
    const rows = await tx
      .select()
      .from(appointments)
      .where(and(eq(appointments.userId, userId), inArray(appointments.standingId, part)));
    const saved = rows.map(appointmentFromRow);
    const kept = new Set(part.reduce((list, id) => withoutStanding(list, id, today), saved).map((a) => a.id));
    for (const gone of chunks(saved.filter((a) => !kept.has(a.id)).map((a) => a.id)))
      await tx.delete(appointments).where(and(eq(appointments.userId, userId), inArray(appointments.id, gone)));
  }
  if (!remove.slots.length) return;
  await removeSlotBookings(tx, userId, remove.slots, today);
  const removed = new Set(remove.slots);
  const rows = await tx
    .select({ id: students.id, slotIds: students.slotIds })
    .from(students)
    .where(eq(students.userId, userId));
  for (const row of rows) {
    if (!row.slotIds.some((id) => removed.has(id))) continue;
    await tx
      .update(students)
      .set({ slotIds: row.slotIds.filter((id) => !removed.has(id)) })
      .where(and(eq(students.userId, userId), eq(students.id, row.id)));
  }
}

/**
 * Blocking dates cancels the makeups booked on them, which gives the credits
 * back, and takes the credit of who had cancelled a class on them. The screen
 * removes the ones it knows; these are the ones another device saved since it loaded.
 */
async function removeBlockedBookings(tx: Tx, userId: string, periods: BlockedPeriod[], today: DateKey) {
  for (const part of chunks(periods)) {
    const rows = await tx
      .select()
      .from(bookings)
      .where(
        and(eq(bookings.userId, userId), or(...part.map((p) => between(bookings.date, p.startDate, p.endDate)))),
      );
    if (rows.length)
      await removeByRule(tx, userId, rows, (saved) =>
        part.reduce((list, period) => removeBookingsOfBlockedPeriod(list, period, today), saved),
      );
  }
}

/** `true` when the batch points to something another device deleted. */
async function missingReferences(tx: Tx, userId: string, refs: ReturnType<typeof newReferences>) {
  const missing = async (table: OwnedTable, ids: string[]) => {
    for (const part of chunks(ids)) {
      const rows = await tx
        .select({ id: table.id })
        .from(table)
        .where(and(eq(table.userId, userId), inArray(table.id, part)));
      if (rows.length < part.length) return true;
    }
    return false;
  };
  return (
    (await missing(students, refs.studentIds)) ||
    (await missing(slots, refs.slotIds)) ||
    (await missing(professionals, refs.professionalIds)) ||
    (await missing(services, refs.serviceIds)) ||
    (await missing(standings, refs.standingIds))
  );
}

/** Applies one batch of changes from the app, all or nothing. */
export async function saveChanges(owner: unknown, input: unknown): Promise<SaveResult> {
  const userId = await ownerId(owner);
  if (!userId) return "signed-out";
  // before any parsing or locking: a flood of saves costs one small statement each
  if (!(await consumeRateLimit(saveLimitKey(userId), SAVE_RATE))) return "busy";
  const changes = parseChanges(input);
  if (!changes) return "invalid";
  const { before, remove } = changes;

  const write = async (tx: Tx) => {
    const account = await lockAccount(tx, userId);
    const today = todayKey(account ? settingsFromRow(account).timeZone : undefined);
    if (setsFutureExit(changes.upsert.students, before.students, today)) throw new InvalidError();
    if (await removalsAreStale(tx, userId, changes)) throw new ConflictError();
    const editedStudents = await mergeStudents(tx, userId, changes.upsert.students, before.students);
    const upsert = await mergeOthers(tx, userId, changes);
    // Vacancies and credits are checked on screen, but two devices can both see the
    // last free seat: compare what is saved before and after this batch.
    // Undoing a "cancelled" mark deletes the row or changes its status: the student
    // takes the seat back and spends the credit that class had earned.
    const removedBookings = before.bookings.filter((b) => remove.bookings.includes(b.id));
    const touch = touchedBy(upsert.bookings, editedStudents, removedBookings, before.bookings);
    const capacityBefore = isEmptyTouch(touch) ? null : await loadCapacityData(tx, userId, touch, today);
    // The screen refuses two visits of one professional at the same time, but two
    // devices can each fill the same free time.
    const clubTouch = clubTouchOf(upsert.appointments, before.appointments);
    const clubBefore = clubTouch.length ? await loadClubVisits(tx, userId, clubTouch) : [];
    const agendaTouch = agendaTouchOf(changes, upsert, editedStudents, today);
    const doubleBefore = agendaTouch ? doubleBooked(await loadBusy(tx, userId, agendaTouch)) : new Set<string>();
    // One batch never brings more slots than the cap, so the grid checks below
    // stay bounded even before the caps are counted again after the writes.
    if (upsert.slots.length > ACCOUNT_LIMITS.slots) throw new LimitError();
    const countsBefore = await countRecords(tx, userId, upsert);
    // The screen refuses overlapping slots, but two devices can each add one that
    // fits its own grid. Overlaps saved before these rules existed stay allowed.
    const checksGrid = upsert.slots.length > 0 || changes.settings !== undefined;
    const overlapsBefore = checksGrid
      ? overlappingPairs(
          (await tx.select().from(slots).where(eq(slots.userId, userId))).map(slotFromRow),
          account ? settingsFromRow(account) : DEFAULT_SETTINGS,
        )
      : new Set<string>();
    if (changes.settings && before.settings) {
      if (!account) throw new ConflictError();
      const grid = await tx.select().from(slots).where(eq(slots.userId, userId));
      const merged = orConflict(
        mergeSettings(before.settings, changes.settings, settingsFromRow(account), grid.map(slotFromRow)),
      );
      // one agenda does not show what the other holds: another device may have added data
      if (merged.agenda !== settingsFromRow(account).agenda && (await hasRecords(tx, userId))) throw new ConflictError();
      await tx.update(studioSettings).set(settingsToRow(userId, merged)).where(eq(studioSettings.userId, userId));
    }

    for (const [table, ids] of [
      [plans, remove.plans],
      [slots, remove.slots],
      [students, remove.students],
      [bookings, remove.bookings],
      [blockedPeriods, remove.blockedPeriods],
      [services, remove.services],
      [professionals, remove.professionals],
      [appointments, remove.appointments],
      [standings, remove.standings],
      [queue, remove.queue],
    ] as const) {
      for (const part of chunks(ids))
        await tx.delete(table).where(and(eq(table.userId, userId), inArray(table.id, part)));
    }
    for (const key of remove.payments) {
      await tx
        .delete(payments)
        .where(
          and(eq(payments.userId, userId), eq(payments.studentId, key.studentId), eq(payments.month, key.month)),
        );
    }

    for (const part of chunks(upsert.plans.map((p) => planToRow(userId, p))))
      await tx
        .insert(plans)
        .values(part)
        .onConflictDoUpdate({ target: [plans.userId, plans.id], set: excluded(plans, ["name", "weeklyClasses", "amount", "club"]) });
    for (const part of chunks(upsert.services.map((s) => serviceToRow(userId, s))))
      await tx
        .insert(services)
        .values(part)
        .onConflictDoUpdate({
          target: [services.userId, services.id],
          set: excluded(services, ["name", "minutes", "price", "gap", "returnDays"]),
        });
    for (const part of chunks(upsert.professionals.map((p) => professionalToRow(userId, p))))
      await tx
        .insert(professionals)
        .values(part)
        .onConflictDoUpdate({
          target: [professionals.userId, professionals.id],
          set: excluded(professionals, ["name", "weekdays", "startTime", "endTime", "pause", "commission"]),
        });
    for (const part of chunks(upsert.standings.map((s) => standingToRow(userId, s))))
      await tx
        .insert(standings)
        .values(part)
        .onConflictDoUpdate({
          target: [standings.userId, standings.id],
          set: excluded(standings, ["studentId", "professionalId", "serviceId", "minutes", "gap", "weekday", "startTime", "since"]),
        });
    for (const part of chunks(upsert.queue.map((q) => queueToRow(userId, q))))
      await tx
        .insert(queue)
        .values(part)
        .onConflictDoUpdate({
          target: [queue.userId, queue.id],
          set: excluded(queue, ["date", "arrived", "serviceId", "professionalId", "studentId", "guestName"]),
        });
    for (const part of chunks(upsert.appointments.map((a) => appointmentToRow(userId, a))))
      await tx
        .insert(appointments)
        .values(part)
        .onConflictDoUpdate({
          target: [appointments.userId, appointments.id],
          set: excluded(appointments, [
            "date",
            "startTime",
            "minutes",
            "professionalId",
            "serviceId",
            "serviceName",
            "price",
            "studentId",
            "guestName",
            "status",
            "standingId",
            "gap",
            "payment",
          ]),
        });
    for (const part of chunks(upsert.slots.map((s) => slotToRow(userId, s))))
      await tx
        .insert(slots)
        .values(part)
        .onConflictDoUpdate({ target: [slots.userId, slots.id], set: excluded(slots, ["weekday", "startTime"]) });
    for (const part of chunks(editedStudents.map((s) => studentToRow(userId, s))))
      await tx
        .insert(students)
        .values(part)
        .onConflictDoUpdate({
          target: [students.userId, students.id],
          set: excluded(students, [
            "name",
            "phone",
            "birthDate",
            "startedAt",
            "active",
            "pauses",
            "slotIds",
            "health",
            "attention",
            "goals",
            "evolution",
            "monthlyFee",
            "healthConsentAt",
          ]),
        });
    for (const part of chunks(upsert.bookings.map((b) => bookingToRow(userId, b))))
      await tx
        .insert(bookings)
        .values(part)
        .onConflictDoUpdate({
          target: [bookings.userId, bookings.id],
          set: excluded(bookings, ["slotId", "date", "kind", "status", "studentId", "guestName"]),
        });
    for (const part of chunks(upsert.blockedPeriods.map((b) => blockedToRow(userId, b))))
      await tx
        .insert(blockedPeriods)
        .values(part)
        .onConflictDoUpdate({
          target: [blockedPeriods.userId, blockedPeriods.id],
          set: excluded(blockedPeriods, ["startDate", "endDate", "reason"]),
        });
    for (const part of chunks(upsert.payments.map((p) => paymentToRow(userId, p))))
      await tx
        .insert(payments)
        .values(part)
        .onConflictDoUpdate({
          target: [payments.userId, payments.studentId, payments.month],
          set: excluded(payments, ["paid", "paidAt", "amount"]),
        });

    await removeDependents(tx, userId, remove, today);
    await removeBookingsOfLeftSlots(tx, userId, editedStudents, before.students, today);
    await removeBlockedBookings(tx, userId, upsert.blockedPeriods, today);
    if (await missingReferences(tx, userId, newReferences(changes))) throw new ConflictError();
    if (await leavesOrphans(tx, userId, remove, today)) throw new ConflictError();

    if (exceedsAccountLimits(countsBefore, await countRecords(tx, userId, upsert))) throw new LimitError();

    if (checksGrid) {
      const [slotRows, [settingsRow]] = [
        await tx.select().from(slots).where(eq(slots.userId, userId)),
        await tx.select().from(studioSettings).where(eq(studioSettings.userId, userId)),
      ];
      const timing = settingsRow ? settingsFromRow(settingsRow) : DEFAULT_SETTINGS;
      const overlapsAfter = overlappingPairs(slotRows.map(slotFromRow), timing);
      if ([...overlapsAfter].some((pair) => !overlapsBefore.has(pair))) throw new ConflictError();
    }

    if (remove.plans.length || editedStudents.some((s) => s.monthlyFee?.planId)) {
      const [studentRows, planRows] = [
        await tx.select().from(students).where(eq(students.userId, userId)),
        await tx.select().from(plans).where(eq(plans.userId, userId)),
      ];
      const savedStudents = studentRows.map(studentFromRow);
      // a rollback of the whole batch, if it would leave a record without its plan
      if (breaksPlans(remove.plans, savedStudents, planRows.map(planFromRow), changes.upsert.students, before.students))
        throw new ConflictError();
    }

    if (agendaTouch) {
      const doubleAfter = doubleBooked(await loadBusy(tx, userId, agendaTouch));
      if ([...doubleAfter].some((pair) => !doubleBefore.has(pair))) throw new FullError();
    }

    if (clubTouch.length) {
      const ids = [...new Set(clubTouch.map((t) => t.studentId))];
      const members = [];
      for (const part of chunks(ids))
        members.push(
          ...(await tx
            .select({ id: students.id, monthlyFee: students.monthlyFee })
            .from(students)
            .where(and(eq(students.userId, userId), inArray(students.id, part)))),
        );
      const planRows = await tx.select().from(plans).where(eq(plans.userId, userId));
      const clubAfter = await loadClubVisits(tx, userId, clubTouch);
      if (exceedsClub(clubTouch, clubBefore, clubAfter, members, planRows.map(planFromRow))) throw new FullError();
    }

    if (capacityBefore && exceedsCapacity(capacityBefore, await loadCapacityData(tx, userId, touch, today), touch))
      throw new FullError();
  };

  try {
    await db.transaction(write);
    return "saved";
  } catch (error) {
    if (error instanceof ConflictError) return "conflict";
    if (error instanceof FullError) return "full";
    if (error instanceof LimitError) return "limit";
    if (error instanceof InvalidError) return "invalid";
    // The driver's error carries the query values (health data): only its code may be logged.
    const code = (error as { cause?: { code?: unknown } } | null)?.cause?.code;
    console.error("saveChanges failed", typeof code === "string" ? code : "no code");
    throw new Error("Não foi possível salvar.");
  }
}

/**
 * What is saved now, for a screen that was left open while another device worked.
 * `null` when it cannot be shown there: another account signed in, or the account
 * passed the limit it shares with the saves.
 */
export async function reloadStudio(owner: unknown): Promise<StudioState | null> {
  const userId = await ownerId(owner);
  if (!userId || !(await consumeRateLimit(saveLimitKey(userId), SAVE_RATE))) return null;
  return loadStudio(userId);
}
