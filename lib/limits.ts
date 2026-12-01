/**
 * Size limits of each record, shared by the screen and the Server Actions, so a
 * single request cannot fill the database.
 *
 * A save sends each edited record twice (`upsert` and `before`), and a Server
 * Action body is capped at 1 MB by Next. A full record (every text at its limit)
 * must fit twice with room to spare: `lib/limits.test.ts` checks it.
 */
export const LIMITS = {
  shortText: 120,
  phone: 40,
  /** Each text of the record (health, attention, goals). */
  longText: 2000,
  /** Each evolution note. */
  noteText: 500,
  slotsPerStudent: 50,
  evolutionNotes: 300,
  /** Records in one save. */
  recordsPerSave: 20000,
  amount: 1_000_000,
} as const;

/** The body limit of a Server Action (Next's default `serverActions.bodySizeLimit`). */
export const ACTION_BODY_BYTES = 1024 * 1024;
