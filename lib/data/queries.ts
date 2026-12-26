import "server-only";
import { eq } from "drizzle-orm";
import { DEFAULT_SETTINGS } from "@/lib/constants";
import { todayKey } from "@/lib/dates";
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
import type { StudioState } from "@/lib/studio-changes";
import {
  appointmentFromRow,
  blockedFromRow,
  bookingFromRow,
  paymentFromRow,
  planFromRow,
  professionalFromRow,
  serviceFromRow,
  settingsFromRow,
  settingsToRow,
  slotFromRow,
  standingFromRow,
  queueFromRow,
  studentFromRow,
} from "./rows";
import { anonymizeOldGuests } from "./retention";

/**
 * Everything the app shows, for one account. Opening the app first drops the names
 * of old one-off guests (`anonymizeOldGuests`, the retention promised in the privacy
 * page) and then only reads: the settings row is created only when it is missing
 * (first visit), and `onConflictDoNothing` keeps two tabs opened at once from
 * creating it twice.
 *
 * The tables are read in one read-only transaction (`repeatable read`), on one
 * connection and one snapshot: read in parallel on the pool, a save from another
 * device landing in between could pair the records from before it with the
 * bookings from after it (a booking of a deleted student, wrong vacancies).
 *
 * Bookings and payments are loaded in full on purpose: the makeup credit
 * balance (`lib/credits.ts`) counts every booking since the student joined, and
 * the save merge compares against the whole saved state.
 */
export async function loadStudio(userId: string): Promise<StudioState> {
  try {
    await anonymizeOldGuests(userId, todayKey());
  } catch (error) {
    // the app still opens; the next visit tries again. Only the code is logged.
    const code = (error as { cause?: { code?: unknown } } | null)?.cause?.code;
    console.error("anonymizeOldGuests failed", typeof code === "string" ? code : "no code");
  }
  const readSettings = (from: Pick<typeof db, "select"> = db) =>
    from.select().from(studioSettings).where(eq(studioSettings.userId, userId));
  const snapshot = await db.transaction(
    async (tx) => ({
      settings: (await readSettings(tx))[0],
      plans: await tx.select().from(plans).where(eq(plans.userId, userId)),
      slots: await tx.select().from(slots).where(eq(slots.userId, userId)),
      students: await tx.select().from(students).where(eq(students.userId, userId)),
      bookings: await tx.select().from(bookings).where(eq(bookings.userId, userId)),
      blockedPeriods: await tx.select().from(blockedPeriods).where(eq(blockedPeriods.userId, userId)),
      payments: await tx.select().from(payments).where(eq(payments.userId, userId)),
      services: await tx.select().from(services).where(eq(services.userId, userId)),
      professionals: await tx.select().from(professionals).where(eq(professionals.userId, userId)),
      appointments: await tx.select().from(appointments).where(eq(appointments.userId, userId)),
      standings: await tx.select().from(standings).where(eq(standings.userId, userId)),
      queue: await tx.select().from(queue).where(eq(queue.userId, userId)),
    }),
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
  let settings = snapshot.settings;
  if (!settings) {
    await db.insert(studioSettings).values(settingsToRow(userId, DEFAULT_SETTINGS)).onConflictDoNothing();
    // Another tab may have created it first: read what was actually saved.
    settings = (await readSettings())[0];
  }
  return {
    settings: settings ? settingsFromRow(settings) : DEFAULT_SETTINGS,
    plans: snapshot.plans.map(planFromRow),
    slots: snapshot.slots.map(slotFromRow),
    students: snapshot.students.map(studentFromRow),
    bookings: snapshot.bookings.map(bookingFromRow),
    blockedPeriods: snapshot.blockedPeriods.map(blockedFromRow),
    payments: snapshot.payments.map(paymentFromRow),
    services: snapshot.services.map(serviceFromRow),
    professionals: snapshot.professionals.map(professionalFromRow),
    appointments: snapshot.appointments.map(appointmentFromRow),
    standings: snapshot.standings.map(standingFromRow),
    queue: snapshot.queue.map(queueFromRow),
  };
}
