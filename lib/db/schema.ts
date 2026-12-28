import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import type {
  ClubPlan,
  ServiceGap,
  VisitPayment,
  AgendaKind,
  BookingKind,
  BusinessType,
  BookingStatus,
  EvolutionNote,
  MonthlyFee,
  Pause,
  Professional,
  Student,
  Weekday,
} from "@/types/pilates";

/* ---------- Better Auth ----------
 * Tables and columns follow the core schema Better Auth expects.
 */

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("session_user_id_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("account_user_id_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

/**
 * Sign-in and sign-up attempts per IP. In the database, not in memory, so the
 * limit holds across every server instance on Vercel.
 */
export const rateLimit = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

/* ---------- Studio ----------
 * Ids are generated in the browser (`newId`), so every key starts with
 * user_id: one account can never write over a row of another, whatever id it sends.
 * Deleting the account removes everything in cascade.
 */

const owner = () =>
  text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });

const money = (name: string) => numeric(name, { precision: 12, scale: 2, mode: "number" });

/** One row per account, created on the first visit. */
export const studioSettings = pgTable("studio_settings", {
  userId: owner().primaryKey(),
  /** null until the account picks its business on the first visit */
  businessType: text("business_type").$type<BusinessType>(),
  /** Accounts from before the agenda by service stay on the grid. */
  agenda: text("agenda").$type<AgendaKind>().notNull().default("grid"),
  sessionMinutes: integer("session_minutes").notNull(),
  breakMinutes: integer("break_minutes").notNull(),
  capacity: integer("capacity").notNull(),
  /** IANA time zone that decides "today" for the account. */
  timeZone: text("time_zone").notNull().default("America/Sao_Paulo"),
  /** Not used since the backup file was removed; dropped in a later migration (two-step rule). */
  lastBackup: date("last_backup"),
});

export const plans = pgTable(
  "plans",
  {
    userId: owner(),
    id: text("id").notNull(),
    name: text("name").notNull(),
    weeklyClasses: integer("weekly_classes").notNull(),
    amount: money("amount").notNull(),
    /** Visits included per month, in the club of the agenda by service. */
    club: jsonb("club").$type<ClubPlan>(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.id] })],
);

/** What the business does, for the agenda by service. */
export const services = pgTable(
  "services",
  {
    userId: owner(),
    id: text("id").notNull(),
    name: text("name").notNull(),
    minutes: integer("minutes").notNull(),
    price: money("price").notNull(),
    /** The pause in the middle, when the professional is free; null without one. */
    gap: jsonb("gap").$type<ServiceGap>(),
    /** Days until the client should come back; null when it does not matter. */
    returnDays: integer("return_days"),
  },
  (t) => [primaryKey({ columns: [t.userId, t.id] })],
);

/** Who works there, with the weekly working hours. */
export const professionals = pgTable(
  "professionals",
  {
    userId: owner(),
    id: text("id").notNull(),
    name: text("name").notNull(),
    weekdays: jsonb("weekdays").$type<Weekday[]>().notNull(),
    startTime: text("start_time").notNull(),
    endTime: text("end_time").notNull(),
    pause: jsonb("pause").$type<Professional["pause"]>(),
    /** Percent of each visit; null means no commission. */
    commission: numeric("commission", { precision: 5, scale: 2 }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.id] })],
);

/** Visits of the agenda by service. No foreign keys: the past stays when a professional leaves. */
export const appointments = pgTable(
  "appointments",
  {
    userId: owner(),
    id: text("id").notNull(),
    date: date("date").notNull(),
    startTime: text("start_time").notNull(),
    minutes: integer("minutes").notNull(),
    professionalId: text("professional_id").notNull(),
    serviceId: text("service_id").notNull(),
    serviceName: text("service_name").notNull(),
    price: money("price").notNull(),
    studentId: text("student_id"),
    guestName: text("guest_name"),
    status: text("status").$type<BookingStatus>().notNull(),
    standingId: text("standing_id"),
    /** The pause in the middle, when the professional is free; null without one. */
    gap: jsonb("gap").$type<ServiceGap>(),
    /** How it was paid; null while it was not. */
    payment: jsonb("payment").$type<VisitPayment>(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.id] }), index("appointments_user_id_date_idx").on(t.userId, t.date)],
);

/** Who comes every week at the same time, in the agenda by service. */
export const standings = pgTable(
  "standings",
  {
    userId: owner(),
    id: text("id").notNull(),
    studentId: text("student_id").notNull(),
    professionalId: text("professional_id").notNull(),
    serviceId: text("service_id").notNull(),
    minutes: integer("minutes").notNull(),
    /** The pause in the middle, when the professional is free; null without one. */
    gap: jsonb("gap").$type<ServiceGap>(),
    weekday: smallint("weekday").$type<Weekday>().notNull(),
    startTime: text("start_time").notNull(),
    since: date("since").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.id] })],
);

/** Walk-ins waiting today, in the agenda by service. Rows of past days are deleted. */
export const queue = pgTable(
  "queue",
  {
    userId: owner(),
    id: text("id").notNull(),
    date: date("date").notNull(),
    /** Seconds since midnight, in the time zone of the account. */
    arrived: integer("arrived").notNull(),
    serviceId: text("service_id").notNull(),
    professionalId: text("professional_id"),
    studentId: text("student_id"),
    guestName: text("guest_name"),
  },
  (t) => [primaryKey({ columns: [t.userId, t.id] })],
);

export const slots = pgTable(
  "slots",
  {
    userId: owner(),
    id: text("id").notNull(),
    weekday: smallint("weekday").$type<Weekday>().notNull(),
    startTime: text("start_time").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.id] })],
);

/** Health data lives here: sensitive under LGPD, never logged or sent elsewhere. */
export const students = pgTable(
  "students",
  {
    userId: owner(),
    id: text("id").notNull(),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    birthDate: date("birth_date"),
    startedAt: date("started_at").notNull(),
    active: boolean("active").notNull(),
    /** When the person left and came back; empty for who left before this column existed. */
    pauses: jsonb("pauses").$type<Pause[]>().notNull().default([]),
    slotIds: jsonb("slot_ids").$type<string[]>().notNull(),
    health: jsonb("health").$type<Student["health"]>().notNull(),
    attention: text("attention").notNull(),
    goals: text("goals").notNull(),
    evolution: jsonb("evolution").$type<EvolutionNote[]>().notNull(),
    monthlyFee: jsonb("monthly_fee").$type<MonthlyFee>(),
    /** When the professional recorded the client's consent to keep the health fields. */
    healthConsentAt: date("health_consent_at"),
  },
  (t) => [primaryKey({ columns: [t.userId, t.id] })],
);

export const bookings = pgTable(
  "bookings",
  {
    userId: owner(),
    id: text("id").notNull(),
    /** no foreign keys: past bookings stay when a slot or student is removed */
    slotId: text("slot_id").notNull(),
    date: date("date").notNull(),
    kind: text("kind").$type<BookingKind>().notNull(),
    status: text("status").$type<BookingStatus>().notNull(),
    studentId: text("student_id"),
    guestName: text("guest_name"),
  },
  (t) => [primaryKey({ columns: [t.userId, t.id] })],
);

export const blockedPeriods = pgTable(
  "blocked_periods",
  {
    userId: owner(),
    id: text("id").notNull(),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    reason: text("reason").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.id] })],
);

/** One row per student and month. */
export const payments = pgTable(
  "payments",
  {
    userId: owner(),
    studentId: text("student_id").notNull(),
    month: text("month").notNull(),
    paid: boolean("paid").notNull(),
    paidAt: date("paid_at"),
    amount: money("amount").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.studentId, t.month] })],
);
