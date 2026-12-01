import "server-only";
import { eq } from "drizzle-orm";
import { DEFAULT_SETTINGS } from "@/lib/constants";
import { db } from "@/lib/db";
import {
  blockedPeriods,
  bookings,
  payments,
  plans,
  slots,
  students,
  studioSettings,
} from "@/lib/db/schema";
import type { StudioState } from "@/lib/studio-changes";
import {
  blockedFromRow,
  bookingFromRow,
  paymentFromRow,
  planFromRow,
  settingsFromRow,
  settingsToRow,
  slotFromRow,
  studentFromRow,
} from "./rows";

/**
 * Everything the app shows, for one account. Opening the app only reads: the
 * settings row is created only when it is missing (first visit), and
 * `onConflictDoNothing` keeps two tabs opened at once from creating it twice.
 *
 * Bookings and payments are loaded in full on purpose: the makeup credit
 * balance (`lib/credits.ts`) counts every booking since the student joined, and
 * the save merge compares against the whole saved state.
 */
export async function loadStudio(userId: string): Promise<StudioState> {
  const readSettings = () => db.select().from(studioSettings).where(eq(studioSettings.userId, userId));
  const [settingsRows, planRows, slotRows, studentRows, bookingRows, blockedRows, paymentRows] =
    await Promise.all([
      readSettings(),
      db.select().from(plans).where(eq(plans.userId, userId)),
      db.select().from(slots).where(eq(slots.userId, userId)),
      db.select().from(students).where(eq(students.userId, userId)),
      db.select().from(bookings).where(eq(bookings.userId, userId)),
      db.select().from(blockedPeriods).where(eq(blockedPeriods.userId, userId)),
      db.select().from(payments).where(eq(payments.userId, userId)),
    ]);
  let settings = settingsRows[0];
  if (!settings) {
    await db.insert(studioSettings).values(settingsToRow(userId, DEFAULT_SETTINGS)).onConflictDoNothing();
    // Another tab may have created it first: read what was actually saved.
    settings = (await readSettings())[0];
  }
  return {
    settings: settings ? settingsFromRow(settings) : DEFAULT_SETTINGS,
    plans: planRows.map(planFromRow),
    slots: slotRows.map(slotFromRow),
    students: studentRows.map(studentFromRow),
    bookings: bookingRows.map(bookingFromRow),
    blockedPeriods: blockedRows.map(blockedFromRow),
    payments: paymentRows.map(paymentFromRow),
  };
}
