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
  /** Times a client left and came back. */
  pauses: 100,
  evolutionNotes: 300,
  /** Records in one save. */
  recordsPerSave: 20000,
  amount: 1_000_000,
} as const;

/** At most two decimal places, as the database keeps money: a third one would come back different. */
export const hasCents = (value: number): boolean => Number(value.toFixed(2)) === value;

/**
 * What earlier versions accepted. Rows saved back then may be this large: they
 * still load and save, as long as the oversized field does not grow (see
 * `validateStudentFields`). Nothing new goes past `LIMITS`.
 */
export const LEGACY_LIMITS = {
  longText: 4000,
  noteText: 4000,
  evolutionNotes: 1000,
} as const;

/** The body limit of a Server Action (Next's default `serverActions.bodySizeLimit`). */
export const ACTION_BODY_BYTES = 1024 * 1024;

/**
 * How many records one account may hold, so a single account (sign-up is open)
 * cannot fill the shared database. The server counts them inside the account
 * lock and refuses only a batch that adds records past the cap: editing or
 * deleting what exists always goes through, and an account saved above a cap
 * before it existed keeps working (see `exceedsAccountLimits`).
 */
export const ACCOUNT_LIMITS = {
  students: 1000,
  /** A grid without overlaps never goes past 672 (7 days of 15-minute sessions). */
  slots: 700,
  plans: 100,
  blockedPeriods: 500,
  services: 200,
  professionals: 50,
  /** Weekly clients of the agenda by service. */
  standings: 1000,
  /** Walk-ins waiting: only the day's, the past ones are deleted. */
  queue: 100,
  /** Attendance, makeups and one-off visits dated in one calendar year. */
  bookingsPerYear: 20_000,
  /** Visits of the agenda by service dated in one calendar year. */
  appointmentsPerYear: 20_000,
  /** Payments of the months of one calendar year. */
  paymentsPerYear: 12_000,
} as const;

export type AccountCounts = Partial<Record<keyof typeof ACCOUNT_LIMITS, number>> & {
  /** By year (`2026`). */
  bookingsByYear?: Record<string, number>;
  paymentsByYear?: Record<string, number>;
  appointmentsByYear?: Record<string, number>;
};

/**
 * `true` when the batch went past a cap: a count above the limit that grew.
 * What was already above it (saved before the caps) does not block the account
 * as long as it does not grow.
 */
export const exceedsAccountLimits = (before: AccountCounts, after: AccountCounts): boolean => {
  const grew = (now: number | undefined, then: number | undefined, limit: number) =>
    now !== undefined && now > limit && now > (then ?? 0);
  const perYear = (
    now: Record<string, number> | undefined,
    then: Record<string, number> | undefined,
    limit: number,
  ) => Object.entries(now ?? {}).some(([year, n]) => grew(n, then?.[year], limit));
  return (
    grew(after.students, before.students, ACCOUNT_LIMITS.students) ||
    grew(after.slots, before.slots, ACCOUNT_LIMITS.slots) ||
    grew(after.plans, before.plans, ACCOUNT_LIMITS.plans) ||
    grew(after.blockedPeriods, before.blockedPeriods, ACCOUNT_LIMITS.blockedPeriods) ||
    grew(after.services, before.services, ACCOUNT_LIMITS.services) ||
    grew(after.professionals, before.professionals, ACCOUNT_LIMITS.professionals) ||
    grew(after.standings, before.standings, ACCOUNT_LIMITS.standings) ||
    grew(after.queue, before.queue, ACCOUNT_LIMITS.queue) ||
    perYear(after.appointmentsByYear, before.appointmentsByYear, ACCOUNT_LIMITS.appointmentsPerYear) ||
    perYear(after.bookingsByYear, before.bookingsByYear, ACCOUNT_LIMITS.bookingsPerYear) ||
    perYear(after.paymentsByYear, before.paymentsByYear, ACCOUNT_LIMITS.paymentsPerYear)
  );
};

/** What the screen says when the account already holds `limit` records of a kind. */
export const accountLimitText = (limit: number, many: string) =>
  `A conta chegou ao limite de ${limit.toLocaleString("pt-BR")} ${many}. Exclua os que não usa mais para cadastrar outro.`;

/** The years of `YYYY-MM-DD` or `YYYY-MM` keys, without repeats. */
export const yearsOf = (keys: string[]): string[] => [...new Set(keys.map((key) => key.slice(0, 4)))];

/**
 * How many saves one account may send per window. The app sends one save per
 * change (a click on "Presente", a record saved), and a busy front desk makes a
 * few per minute; 120 a minute (two per second, nonstop) leaves room for anyone
 * marking a whole class in a row, and only stops a script. Counted per account,
 * in the database (`rate_limit`, the table of Better Auth's own limit), so it
 * holds across every server instance.
 */
export const SAVE_RATE = { windowMs: 60_000, max: 120 } as const;

/** The account's counter in `rate_limit` (Better Auth's own keys start with an IP). */
export const saveLimitKey = (userId: string) => `save-changes:${userId}`;
