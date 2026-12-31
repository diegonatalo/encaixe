import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyStudent } from "@/lib/students";
import { emptyChanges } from "@/lib/studio-changes";

const transaction = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ db: { transaction } }));
const user = vi.hoisted(() => ({ current: { id: "u1" } as { id: string } | null }));
vi.mock("@/lib/session", () => ({ getCurrentUser: async () => user.current }));
const loadStudio = vi.hoisted(() => vi.fn(async (userId: string) => ({ owner: userId })));
vi.mock("./queries", () => ({ loadStudio }));
const consumeRateLimit = vi.hoisted(() => vi.fn<(key: string, limit: unknown) => Promise<boolean>>(async () => true));
vi.mock("@/lib/account-rate-limit", () => ({ consumeRateLimit }));

import { reloadStudio, saveChanges } from "./actions";
import { DEFAULT_SETTINGS } from "@/lib/constants";
import { creditTotal } from "@/lib/credits";
import { addDays, todayKey } from "@/lib/dates";
import { appointments, blockedPeriods, bookings, payments, plans, professionals, services, slots, queue, standings, students, studioSettings } from "@/lib/db/schema";
import { ACCOUNT_LIMITS, SAVE_RATE } from "@/lib/limits";
import { removeUpcomingBookingsOfSlot } from "@/lib/schedule";
import { diffStudio, type StudioState } from "@/lib/studio-changes";
import type { Appointment, Booking, ClassSlot, Plan, Professional, QueueEntry, Service, Standing, Student } from "@/types/pilates";
import { appointmentToRow, bookingFromRow, bookingToRow, planToRow, professionalToRow, serviceToRow, settingsToRow, slotToRow, standingToRow, studentToRow } from "./rows";

const base = { ...createEmptyStudent("a", "2026-01-01"), name: "Ana" };

beforeEach(() => {
  transaction.mockReset();
  loadStudio.mockClear();
  user.current = { id: "u1" };
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("reloadStudio", () => {
  it("lê os dados da conta da tela", async () => {
    expect(await reloadStudio("u1")).toEqual({ owner: "u1" });
  });

  it("não lê nada sem sessão, com outra conta ou acima do limite", async () => {
    consumeRateLimit.mockResolvedValueOnce(false);
    expect(await reloadStudio("u1")).toBeNull();
    user.current = { id: "u2" };
    expect(await reloadStudio("u1")).toBeNull();
    user.current = null;
    expect(await reloadStudio("u1")).toBeNull();
    expect(loadStudio).not.toHaveBeenCalled();
  });
});

describe("saveChanges", () => {
  it.each([null, { id: "u2" }])("sem a conta da tela, não grava e diz por quê (%j)", async (other) => {
    user.current = other;
    expect(await saveChanges("u1", emptyChanges())).toBe("signed-out");
    expect(transaction).not.toHaveBeenCalled();
  });

  it("recusa dados fora do formato", async () => {
    expect(await saveChanges("u1", { upsert: "x" })).toBe("invalid");
    expect(transaction).not.toHaveBeenCalled();
  });

  it("recusa sem abrir transação quando a conta passou do limite de gravações", async () => {
    consumeRateLimit.mockResolvedValueOnce(false);
    expect(await saveChanges("u1", emptyChanges())).toBe("busy");
    expect(consumeRateLimit).toHaveBeenCalledWith("save-changes:u1", SAVE_RATE);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("não leva os valores da ficha para o erro nem para o log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const failure = new Error("Failed query: insert\nparams: hérnia de disco", { cause: { code: "40001" } });
    transaction.mockRejectedValue(failure);

    const error = await saveChanges("u1", emptyChanges()).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).not.toContain("hérnia");
    expect((error as Error).cause).toBeUndefined();
    const logged = log.mock.calls.flat().map(String).join(" ");
    expect(logged).not.toContain("hérnia");
    expect(logged).toContain("40001");
  });

  it("devolve conflito sem gravar quando o campo mudou no banco", async () => {
    const insert = vi.fn();
    const locked = [studentToRow("u1", { ...base, goals: "do outro aparelho" })];
    // a trava da conta e, depois dela, as fichas
    const select = () => ({
      from: () => ({ where: () => ({ for: async () => [], orderBy: () => ({ for: async () => locked }) }) }),
    });
    transaction.mockImplementation((run: (tx: unknown) => unknown) => run({ select, insert }));

    const changes = emptyChanges();
    changes.upsert.students.push({ ...base, goals: "deste aparelho" });
    changes.before.students.push(base);

    expect(await saveChanges("u1", changes)).toBe("conflict");
    expect(insert).not.toHaveBeenCalled();
  });

  /** A transaction whose slots table holds `saved`, plus what the batch inserted. */
  const gridTx = (saved: Parameters<typeof slotToRow>[1][]) => {
    const settings = settingsToRow("u1", DEFAULT_SETTINGS);
    const grid = saved.map((slot) => slotToRow("u1", slot));
    const rowsOf = (table: unknown) => (table === studioSettings ? [settings] : table === slots ? [...grid] : []);
    const select = (fields?: { n?: unknown }) => ({
      from: (table: unknown) => ({
        where: () => {
          const rows = fields?.n ? [{ n: rowsOf(table).length }] : rowsOf(table);
          return { then: (resolve: (r: unknown) => unknown) => resolve(rows), for: async () => rows };
        },
      }),
    });
    const insert = vi.fn((table: unknown) => ({
      values: (rows: ReturnType<typeof slotToRow>[]) => ({
        onConflictDoUpdate: async () => {
          if (table === slots) grid.push(...rows);
        },
      }),
    }));
    transaction.mockImplementation(async (run: (tx: unknown) => unknown) => run({ select, insert }));
  };

  it("devolve conflito quando outro aparelho criou um horário que se sobrepõe", async () => {
    gridTx([{ id: "s1", weekday: 1, startTime: "08:00" }]);
    const changes = emptyChanges();
    changes.upsert.slots.push({ id: "s2", weekday: 1, startTime: "08:30" });

    expect(await saveChanges("u1", changes)).toBe("conflict");
  });

  it("horários sobrepostos salvos antes da regra não impedem de criar outro que não conflita", async () => {
    gridTx([
      { id: "s1", weekday: 1, startTime: "08:00" },
      { id: "s2", weekday: 1, startTime: "08:30" },
    ]);
    const changes = emptyChanges();
    changes.upsert.slots.push({ id: "s3", weekday: 2, startTime: "08:00" });

    expect(await saveChanges("u1", changes)).toBe("saved");
  });
  /**
   * A transaction over tables kept in memory, with one account. Of the filters it
   * only knows the row ids: a read by id brings those rows (any other read, the
   * whole table) and a delete takes out the rows whose id is in the filter.
   * Enough for the capacity, credit and account-cap checks.
   */
  const memoryTx = (tables: Map<unknown, Record<string, unknown>[]>) => {
    const rowsOf = (table: unknown) => tables.get(table) ?? [];
    const byId = (table: unknown, filter: SQL) => {
      const { params } = new PgDialect().sqlToQuery(filter);
      return rowsOf(table).filter((row) => row.id !== undefined && params.includes(row.id));
    };
    const result = (rows: unknown[]) => ({
      then: (resolve: (r: unknown) => unknown) => resolve(rows),
      for: async () => rows,
      orderBy: () => ({ for: async () => rows }),
    });
    const select = vi.fn((fields?: Record<string, unknown>) => ({
      from: (table: unknown) => ({
        where: (filter: SQL) => {
          const found = byId(table, filter);
          return result(fields?.n ? [{ n: rowsOf(table).length }] : found.length ? found : [...rowsOf(table)]);
        },
      }),
    }));
    const insert = vi.fn((table: unknown) => ({
      values: (rows: Record<string, unknown>[]) => ({
        onConflictDoUpdate: async () => {
          const list = rowsOf(table).filter((row) => !rows.some((r) => r.id === row.id));
          tables.set(table, [...list, ...rows]);
        },
      }),
    }));
    const remove = vi.fn((table: unknown) => ({
      where: async (filter: SQL) => {
        const gone = byId(table, filter);
        tables.set(table, rowsOf(table).filter((row) => !gone.includes(row)));
      },
    }));
    const set = vi.fn((values: unknown) => ({ where: async () => void values }));
    const update = vi.fn(() => ({ set }));
    transaction.mockImplementation(async (run: (tx: unknown) => unknown) =>
      run({ select, insert, delete: remove, update }),
    );
    return Object.assign(insert, { remove, set, select });
  };

  const settingsRow = (capacity: number) => settingsToRow("u1", { ...DEFAULT_SETTINGS, capacity });

  it("recusa como vaga cheia, não como outro aparelho, reativar uma aula desmarcada cuja vaga foi ocupada", async () => {
    // capacidade 2: Ana e Bia fixas; Ana desmarcou e Caio repôs na vaga dela
    const cancelled: Booking = {
      id: "ca", slotId: "s1", date: "2026-11-09", kind: "regular", status: "cancelled", studentId: "a", guestName: null,
    };
    const makeup: Booking = { ...cancelled, id: "mc", kind: "makeup", status: "scheduled", studentId: "c" };
    const { select } = memoryTx(
      new Map<unknown, Record<string, unknown>[]>([
        [studioSettings, [settingsRow(2)]],
        [slots, [slotToRow("u1", { id: "s1", weekday: 1, startTime: "08:00" })]],
        [
          students,
          [
            studentToRow("u1", { ...base, slotIds: ["s1"] }),
            studentToRow("u1", { ...base, id: "b", name: "Bia", slotIds: ["s1"] }),
            studentToRow("u1", { ...base, id: "c", name: "Caio" }),
          ],
        ],
        [bookings, [bookingToRow("u1", cancelled), bookingToRow("u1", makeup)]],
      ]),
    );
    const changes = emptyChanges();
    changes.upsert.bookings.push({ ...cancelled, status: "present" });
    changes.before.bookings.push(cancelled);

    expect(await saveChanges("u1", changes)).toBe("full");
    // the capacity check reads who holds a seat, never the health texts of the records
    const columns = select.mock.calls.flatMap(([fields]) => (fields ? Object.keys(fields) : []));
    expect(columns).toEqual(expect.arrayContaining(["id", "active", "slotIds", "startedAt"]));
    expect(columns).not.toContain("health");
  });

  describe("aluno ou horário excluído em outro aparelho", () => {
    const slot = { id: "s1", weekday: 1, startTime: "08:00" } as const;
    const present: Booking = {
      id: "bp", slotId: "s1", date: "2026-11-09", kind: "regular", status: "present", studentId: "a", guestName: null,
    };
    const account = (withStudent: boolean) =>
      memoryTx(
        new Map<unknown, Record<string, unknown>[]>([
          [studioSettings, [settingsRow(3)]],
          [slots, [slotToRow("u1", slot)]],
          [students, withStudent ? [studentToRow("u1", { ...base, slotIds: ["s1"] })] : []],
        ]),
      );

    it("recusa a presença marcada para quem já foi excluído", async () => {
      account(false);
      const changes = emptyChanges();
      changes.upsert.bookings.push(present);
      expect(await saveChanges("u1", changes)).toBe("conflict");
    });

    it("grava a presença de quem existe", async () => {
      account(true);
      const changes = emptyChanges();
      changes.upsert.bookings.push(present);
      expect(await saveChanges("u1", changes)).toBe("saved");
    });

    it("excluir o aluno apaga também presenças e pagamentos que a tela não conhecia", async () => {
      const { remove } = account(true);
      const changes = emptyChanges();
      changes.remove.students.push("a");
      expect(await saveChanges("u1", changes)).toBe("saved");
      const tables = remove.mock.calls.map(([table]) => table);
      expect(tables).toEqual(expect.arrayContaining([students, bookings, payments]));
    });

    it("excluir o horário o tira das fichas que a tela não conhecia", async () => {
      const { set } = account(true);
      const changes = emptyChanges();
      changes.remove.slots.push("s1");
      expect(await saveChanges("u1", changes)).toBe("saved");
      expect(set).toHaveBeenCalledWith({ slotIds: [] });
    });
  });

  describe("saldo de reposições", () => {
    const grid: ClassSlot[] = [
      { id: "s1", weekday: 1, startTime: "08:00" },
      { id: "s2", weekday: 1, startTime: "09:00" },
    ];
    const ana: Student = { ...base, slotIds: ["s1"] };
    // segundas-feiras bem depois de hoje, em qualquer dia em que o teste rodar
    const cancelled: Booking = {
      id: "ca", slotId: "s1", date: "2999-01-07", kind: "regular", status: "cancelled", studentId: "a", guestName: null,
    };
    const makeup: Booking = { ...cancelled, id: "mk", slotId: "s2", date: "2999-01-14", kind: "makeup", status: "scheduled" };

    /** O que a tela mostra, e o banco com isso mais o que o outro aparelho gravou depois. */
    const studio = (screen: Booking[], otherDevice: Booking[] = [], others: Student[] = []) => {
      const state: StudioState = {
        settings: DEFAULT_SETTINGS, plans: [], slots: grid, students: [ana, ...others], bookings: screen, blockedPeriods: [], payments: [], services: [], professionals: [], appointments: [], standings: [], queue: [],
      };
      const tables = new Map<unknown, Record<string, unknown>[]>([
        [studioSettings, [settingsRow(3)]],
        [slots, grid.map((slot) => slotToRow("u1", slot))],
        [students, [ana, ...others].map((s) => studentToRow("u1", s))],
        [bookings, [...screen, ...otherDevice].map((b) => bookingToRow("u1", b))],
        [blockedPeriods, []],
      ]);
      memoryTx(tables);
      const savedBookings = () => (tables.get(bookings) ?? []).map((row) => bookingFromRow(row as never));
      return { state, savedBookings, balance: () => creditTotal("a", savedBookings()) };
    };

    /** O que a tela de Horários envia ao excluir o horário. */
    const withoutSlot = (state: StudioState, slotId: string): StudioState => ({
      ...state,
      slots: state.slots.filter((s) => s.id !== slotId),
      students: state.students.map((s) => ({ ...s, slotIds: s.slotIds.filter((id) => id !== slotId) })),
      bookings: removeUpcomingBookingsOfSlot(state.bookings, slotId, "2026-12-22"),
    });

    it("exclui o horário cuja aula desmarcada já pagou uma reposição, sem mudar o saldo", async () => {
      const { state, balance, savedBookings } = studio([cancelled, makeup]);
      expect(balance()).toBe(0);
      expect(await saveChanges("u1", diffStudio(state, withoutSlot(state, "s1")))).toBe("saved");
      expect(balance()).toBe(0);
      expect(savedBookings().map((b) => b.id)).toEqual(["ca", "mk"]);
    });

    it("excluir o horário devolve o crédito da reposição que só o outro aparelho conhecia", async () => {
      const { state, balance, savedBookings } = studio([cancelled], [makeup]);
      expect(balance()).toBe(0);
      expect(await saveChanges("u1", diffStudio(state, withoutSlot(state, "s2")))).toBe("saved");
      expect(balance()).toBe(1);
      expect(savedBookings().map((b) => b.id)).toEqual(["ca"]);
    });

    it("excluir o horário mantém a reposição já feita e o crédito que ela usou", async () => {
      const done: Booking = { ...makeup, date: "2026-01-12", status: "present" };
      const { state, balance, savedBookings } = studio([cancelled], [done]);
      expect(await saveChanges("u1", diffStudio(state, withoutSlot(state, "s2")))).toBe("saved");
      expect(balance()).toBe(0);
      expect(savedBookings().map((b) => b.id)).toEqual(["ca", "mk"]);
    });

    it("excluir o horário mantém a aula desmarcada cujo crédito o outro aparelho usou", async () => {
      const other: Booking = { ...cancelled, id: "ca2", slotId: "s2" };
      const { state, balance, savedBookings } = studio([], [other, { ...makeup, slotId: "s1" }]);
      expect(balance()).toBe(0);
      expect(await saveChanges("u1", diffStudio(state, withoutSlot(state, "s2")))).toBe("saved");
      expect(balance()).toBe(0);
      expect(savedBookings().map((b) => b.id)).toEqual(["ca2", "mk"]);
    });

    it("recusa o aluno fixo novo que lotaria a aula da reposição que o outro aparelho marcou", async () => {
      // a turma de 3 do s2 tem Bia e Caio; a Ana repõe na terceira vaga
      const others = ["b", "c"].map((id): Student => ({ ...base, id, name: id, slotIds: ["s2"] }));
      const { state, balance } = studio([cancelled], [makeup], others);
      expect(balance()).toBe(0);
      const novo: Student = { ...base, id: "n", name: "Nina", slotIds: ["s2"] };
      expect(await saveChanges("u1", diffStudio(state, { ...state, students: [...state.students, novo] }))).toBe("full");
      expect(balance()).toBe(0);
    });

    it("bloquear a data devolve o crédito da reposição que só o outro aparelho conhecia", async () => {
      const { state, balance, savedBookings } = studio([cancelled], [makeup]);
      expect(balance()).toBe(0);
      const holiday = { id: "p1", startDate: makeup.date, endDate: makeup.date, reason: "Feriado" };
      expect(await saveChanges("u1", diffStudio(state, { ...state, blockedPeriods: [holiday] }))).toBe("saved");
      expect(balance()).toBe(1);
      expect(savedBookings().map((b) => b.id)).toEqual(["ca"]);
    });

    it("bloquear a data tira o crédito da aula que o outro aparelho desmarcou nela", async () => {
      const { state, balance } = studio([], [cancelled]);
      expect(balance()).toBe(1);
      const holiday = { id: "p1", startDate: cancelled.date, endDate: cancelled.date, reason: "Feriado" };
      expect(await saveChanges("u1", diffStudio(state, { ...state, blockedPeriods: [holiday] }))).toBe("saved");
      expect(balance()).toBe(0);
    });

    it("bloquear a data mantém a aula desmarcada cujo crédito já foi usado em outro dia", async () => {
      const { state, balance, savedBookings } = studio([], [cancelled, makeup]);
      const holiday = { id: "p1", startDate: cancelled.date, endDate: cancelled.date, reason: "Feriado" };
      expect(await saveChanges("u1", diffStudio(state, { ...state, blockedPeriods: [holiday] }))).toBe("saved");
      expect(balance()).toBe(0);
      expect(savedBookings().map((b) => b.id)).toEqual(["ca", "mk"]);
    });

    it("trocar o horário fixo tira o crédito da aula que o outro aparelho desmarcou no antigo", async () => {
      const { state, balance } = studio([], [cancelled]);
      const moved = { ...state, students: [{ ...ana, slotIds: ["s2"] }] };
      expect(await saveChanges("u1", diffStudio(state, moved))).toBe("saved");
      expect(balance()).toBe(0);
    });

    it("o mesmo lote enviado de novo (a resposta se perdeu na rede) não grava em dobro", async () => {
      const { state, savedBookings, balance } = studio([cancelled]);
      const changes = diffStudio(state, { ...state, bookings: [cancelled, makeup] });
      expect(await saveChanges("u1", changes)).toBe("saved");
      expect(await saveChanges("u1", changes)).toBe("saved");
      expect(savedBookings().map((b) => b.id)).toEqual(["ca", "mk"]);
      expect(balance()).toBe(0);
    });

    it("o lote reenviado não passa por cima do que outro aparelho mudou no meio", async () => {
      const { state, savedBookings } = studio([makeup, cancelled]);
      const marked = (status: Booking["status"]) =>
        diffStudio(state, { ...state, bookings: [{ ...makeup, status }, cancelled] });
      expect(await saveChanges("u1", marked("absent"))).toBe("saved");
      expect(await saveChanges("u1", marked("present"))).toBe("conflict");
      expect(savedBookings().find((b) => b.id === "mk")?.status).toBe("absent");
    });
  });

  describe("serviços e equipe", () => {
    const corte: Service = { id: "sv1", name: "Corte", minutes: 40, price: 50 };
    const caio: Professional = { id: "pr1", name: "Caio", weekdays: [2, 3], start: "09:00", end: "18:00", pause: null };
    const account = (savedServices: Service[], team: Professional[]) => {
      const tables = new Map<unknown, Record<string, unknown>[]>([
        [studioSettings, [settingsRow(3)]],
        [services, savedServices.map((s) => serviceToRow("u1", s))],
        [professionals, team.map((p) => professionalToRow("u1", p))],
      ]);
      memoryTx(tables);
      return tables;
    };

    it("grava os novos e apaga os removidos", async () => {
      const tables = account([corte], []);
      const changes = emptyChanges();
      changes.remove.services.push("sv1");
      changes.before.services.push(corte);
      changes.upsert.services.push({ ...corte, id: "sv2", name: "Barba" });
      changes.upsert.professionals.push(caio);
      expect(await saveChanges("u1", changes)).toBe("saved");
      expect(tables.get(services)!.map((r) => r.id)).toEqual(["sv2"]);
      expect(tables.get(professionals)).toEqual([professionalToRow("u1", caio)]);
    });

    it("não apaga um serviço que outro aparelho editou", async () => {
      account([{ ...corte, price: 60 }], []);
      const changes = emptyChanges();
      changes.remove.services.push("sv1");
      changes.before.services.push(corte);
      expect(await saveChanges("u1", changes)).toBe("conflict");
    });

    it("início num aparelho e fim no outro: conflito se o dia terminaria antes de começar", async () => {
      account([], [{ ...caio, end: "12:00" }]);
      const changes = emptyChanges();
      changes.upsert.professionals.push({ ...caio, start: "13:00" });
      changes.before.professionals.push(caio);
      expect(await saveChanges("u1", changes)).toBe("conflict");
    });

    it("recusa acima do teto da conta", async () => {
      account([], Array.from({ length: ACCOUNT_LIMITS.professionals }, (_, i) => ({ ...caio, id: `x${i}` })));
      const changes = emptyChanges();
      changes.upsert.professionals.push(caio);
      expect(await saveChanges("u1", changes)).toBe("limit");
    });
  });

  describe("agenda por serviço", () => {
    const corte: Service = { id: "s", name: "Corte", minutes: 40, price: 50 };
    const caio: Professional = { id: "c", name: "Caio", weekdays: [5], start: "09:00", end: "19:00", pause: null };
    // 08/01/2027 é sexta
    const visit = (id: string, start: string, more: Partial<Appointment> = {}): Appointment => ({
      id, date: "2027-01-08", start, minutes: 40, professionalId: "c", serviceId: "s", serviceName: "Corte", price: 50,
      studentId: null, guestName: "Rui", status: "scheduled", standingId: null, ...more,
    });
    const weekly: Standing = {
      id: "f", studentId: "a", professionalId: "c", serviceId: "s", minutes: 40, weekday: 5, start: "10:00", since: "2027-01-01",
    };
    const account = (saved: { visits?: Appointment[]; weekly?: Standing[]; active?: boolean; services?: Service[] } = {}) => {
      const tables = new Map<unknown, Record<string, unknown>[]>([
        [studioSettings, [settingsToRow("u1", { ...DEFAULT_SETTINGS, businessType: "barber", agenda: "service" })]],
        [services, (saved.services ?? [corte]).map((x) => serviceToRow("u1", x))],
        [professionals, [professionalToRow("u1", caio)]],
        [students, [studentToRow("u1", { ...base, active: saved.active ?? true })]],
        [appointments, (saved.visits ?? []).map((x) => appointmentToRow("u1", x))],
        [standings, (saved.weekly ?? []).map((x) => standingToRow("u1", x))],
      ]);
      memoryTx(tables);
      return tables;
    };
    const adding = (...list: Appointment[]) => {
      const changes = emptyChanges();
      changes.upsert.appointments.push(...list);
      return changes;
    };

    it("grava dois atendimentos seguidos", async () => {
      const tables = account({ visits: [visit("v1", "10:00")] });
      expect(await saveChanges("u1", adding(visit("v2", "10:40")))).toBe("saved");
      expect(tables.get(appointments)).toHaveLength(2);
    });

    it("grava alguém na pausa do serviço, e recusa quem passa dela", async () => {
      const color = visit("cor", "14:00", { minutes: 120, gap: { after: 40, minutes: 35 } });
      const tables = account({ visits: [color] });
      expect(await saveChanges("u1", adding(visit("v", "14:40", { minutes: 35 })))).toBe("saved");
      expect(tables.get(appointments)).toHaveLength(2);
      account({ visits: [color] });
      expect(await saveChanges("u1", adding(visit("v", "14:40")))).toBe("full");
    });

    it("recusa a pausa que deixou de caber no serviço que outro aparelho encurtou", async () => {
      account({ services: [{ ...corte, minutes: 60 }] });
      const long = { ...corte, minutes: 120 };
      const changes = emptyChanges();
      changes.upsert.services.push({ ...long, gap: { after: 40, minutes: 35 } });
      changes.before.services.push(long);
      expect(await saveChanges("u1", changes)).toBe("conflict");
    });

    it("recusa o segundo atendimento do profissional na mesma hora", async () => {
      account({ visits: [visit("v1", "10:00")] });
      expect(await saveChanges("u1", adding(visit("v2", "10:20")))).toBe("full");
    });

    it("recusa o atendimento em cima de um cliente fixo, e aceita se ele desmarcou o dia", async () => {
      account({ weekly: [weekly] });
      expect(await saveChanges("u1", adding(visit("v", "10:20")))).toBe("full");
      const off = visit("f:2027-01-08", "10:00", { studentId: "a", guestName: null, status: "cancelled", standingId: "f" });
      account({ weekly: [weekly], visits: [off] });
      expect(await saveChanges("u1", adding(visit("v", "10:20")))).toBe("saved");
    });

    it("recusa marcar de novo o dia do cliente fixo que já foi ocupado", async () => {
      const off = visit("f:2027-01-08", "10:00", { studentId: "a", guestName: null, status: "cancelled", standingId: "f" });
      account({ weekly: [weekly], visits: [off, visit("v", "10:20")] });
      const changes = emptyChanges();
      changes.remove.appointments.push(off.id);
      changes.before.appointments.push(off);
      expect(await saveChanges("u1", changes)).toBe("full");
    });

    it("recusa uma saída que ainda não chegou, e aceita a de hoje e a que já estava salva", async () => {
      const today = todayKey(DEFAULT_SETTINGS.timeZone);
      const leaving = (from: string) => {
        const changes = emptyChanges();
        changes.upsert.students.push({ ...base, active: false, pauses: [{ from, to: null }] });
        changes.before.students.push(base);
        return changes;
      };
      account();
      expect(await saveChanges("u1", leaving(addDays(today, 30)))).toBe("invalid");
      account();
      expect(await saveChanges("u1", leaving(today))).toBe("saved");

      const gone = { ...base, active: false, pauses: [{ from: addDays(today, 30), to: null }] };
      account().set(students, [studentToRow("u1", gone)]);
      const editing = emptyChanges();
      editing.upsert.students.push({ ...gone, goals: "Postura" });
      editing.before.students.push(gone);
      expect(await saveChanges("u1", editing)).toBe("saved");
    });

    it("recusa reativar a ficha cujo horário fixo foi ocupado", async () => {
      account({ active: false, weekly: [weekly], visits: [visit("v", "10:20")] });
      const changes = emptyChanges();
      changes.upsert.students.push({ ...base, active: true });
      changes.before.students.push({ ...base, active: false });
      expect(await saveChanges("u1", changes)).toBe("full");
    });

    it("um conflito que já estava salvo não impede de marcar a presença", async () => {
      const old = [visit("v1", "10:00"), visit("v2", "10:20")];
      account({ visits: old });
      const changes = adding({ ...old[0], status: "present" });
      changes.before.appointments.push(old[0]);
      expect(await saveChanges("u1", changes)).toBe("saved");
    });

    it("recusa o cliente fixo de um serviço que outro aparelho excluiu", async () => {
      account({ services: [] });
      const changes = emptyChanges();
      changes.upsert.standings.push(weekly);
      expect(await saveChanges("u1", changes)).toBe("conflict");
    });

    it("não exclui o profissional nem o serviço que ganhou um cliente fixo em outro aparelho", async () => {
      account({ weekly: [weekly] });
      const team = emptyChanges();
      team.remove.professionals.push("c");
      team.before.professionals.push(caio);
      expect(await saveChanges("u1", team)).toBe("conflict");
      const work = emptyChanges();
      work.remove.services.push("s");
      work.before.services.push(corte);
      expect(await saveChanges("u1", work)).toBe("conflict");
    });

    const waiting: QueueEntry = {
      id: "q", date: "2027-01-08", arrived: 36_000, serviceId: "s", professionalId: null, studentId: null, guestName: "Ana",
    };
    const seating = (start: string) => {
      const changes = adding(visit("q", start, { guestName: "Ana" }));
      changes.remove.queue.push("q");
      changes.before.queue.push(waiting);
      return changes;
    };

    it("entra na fila e é encaixado; o segundo aparelho não encaixa a mesma pessoa de novo", async () => {
      const tables = account();
      const joining = emptyChanges();
      joining.upsert.queue.push(waiting);
      expect(await saveChanges("u1", joining)).toBe("saved");
      expect(tables.get(queue)).toHaveLength(1);
      expect(await saveChanges("u1", seating("10:00"))).toBe("saved");
      expect(tables.get(queue)).toEqual([]);
      expect(await saveChanges("u1", seating("11:00"))).toBe("conflict");
      expect(tables.get(appointments)).toHaveLength(1);
    });

    it("recusa na fila quem não tem nome, um serviço excluído e mais gente que o limite", async () => {
      const joining = (...list: QueueEntry[]) => {
        const changes = emptyChanges();
        changes.upsert.queue.push(...list);
        return changes;
      };
      account();
      expect(await saveChanges("u1", joining({ ...waiting, guestName: null }))).toBe("invalid");
      const many = Array.from({ length: 101 }, (_, i) => ({ ...waiting, id: `q${i}` }));
      expect(await saveChanges("u1", joining(...many))).toBe("limit");
      account({ services: [] });
      expect(await saveChanges("u1", joining(waiting))).toBe("conflict");
    });

    it("grava o recebimento, e recusa clube sem ficha ou percentual impossível", async () => {
      const payment = { method: "pix" as const, amount: 50, paidAt: "2027-01-08", commission: 50 };
      const tables = account({ visits: [visit("v", "10:00")] });
      const paying = (more: object) => {
        const changes = adding(visit("v", "10:00", { status: "present", payment: { ...payment, ...more } }));
        changes.before.appointments.push(visit("v", "10:00"));
        return changes;
      };
      expect(await saveChanges("u1", paying({ method: "club" }))).toBe("invalid");
      expect(await saveChanges("u1", paying({ commission: 101 }))).toBe("invalid");
      expect(await saveChanges("u1", paying({}))).toBe("saved");
      expect(tables.get(appointments)).toEqual([expect.objectContaining({ payment })]);
    });

    it("dois aparelhos não usam o mesmo último atendimento do clube", async () => {
      const club: Plan = { id: "p", name: "Clube", weeklyClasses: 1, amount: 100, club: { serviceId: "s", visits: 2 } };
      const payment = { method: "club" as const, amount: 50, paidAt: "2027-01-08", commission: 50 };
      const mine = { studentId: "a", guestName: null };
      const member = (used: number) => {
        const tables = account({
          visits: [
            visit("c1", "09:00", { ...mine, date: "2027-01-01", payment }),
            visit("c2", "09:00", { ...mine, date: used > 1 ? "2027-01-04" : "2026-12-28", payment }),
            visit("v", "10:00", mine),
          ],
        });
        tables.set(plans, [planToRow("u1", club)]);
        tables.set(students, [
          studentToRow("u1", { ...base, monthlyFee: { planId: "p", customAmount: null, dueDay: 5 } }),
        ]);
      };
      const using = adding(visit("v", "10:00", { ...mine, status: "present", payment }));
      using.before.appointments.push(visit("v", "10:00", mine));
      member(1);
      expect(await saveChanges("u1", using)).toBe("saved");
      member(2);
      expect(await saveChanges("u1", using)).toBe("full");
    });

    it("uma aba aberta antes do recebimento muda o resto sem apagar o que foi pago", async () => {
      const payment = { method: "pix" as const, amount: 50, paidAt: "2027-01-08", commission: 50 };
      const tables = account({ visits: [visit("v", "10:00", { payment })] });
      const changes = adding(visit("v", "10:00", { status: "present" }));
      changes.before.appointments.push(visit("v", "10:00"));
      expect(await saveChanges("u1", changes)).toBe("saved");
      expect(tables.get(appointments)).toEqual([expect.objectContaining({ status: "present", payment })]);
    });

    it("não exclui o serviço de um clube, nem cria clube de um serviço excluído", async () => {
      const club: Plan = { id: "p", name: "Clube", weeklyClasses: 1, amount: 160, club: { serviceId: "s", visits: 4 } };
      const tables = account();
      tables.set(plans, [planToRow("u1", club)]);
      const work = emptyChanges();
      work.remove.services.push("s");
      work.before.services.push(corte);
      expect(await saveChanges("u1", work)).toBe("conflict");
      account({ services: [] });
      const creating = emptyChanges();
      creating.upsert.plans.push(club);
      expect(await saveChanges("u1", creating)).toBe("conflict");
    });

    it("não troca o tipo de agenda de uma conta com dados", async () => {
      account();
      const settings = { ...DEFAULT_SETTINGS, businessType: "barber" as const, agenda: "service" as const };
      const changes = emptyChanges();
      changes.settings = { ...settings, businessType: "pilates", agenda: "grid" };
      changes.before.settings = settings;
      expect(await saveChanges("u1", changes)).toBe("conflict");
    });
  });

  describe("teto de registros por conta", () => {
    const plan = (i: number): Plan => ({ id: `p${i}`, name: `Plano ${i}`, weeklyClasses: 1, amount: 100 });
    const accountWith = (count: number) =>
      memoryTx(
        new Map<unknown, Record<string, unknown>[]>([
          [studioSettings, [settingsRow(3)]],
          [plans, Array.from({ length: count }, (_, i) => planToRow("u1", plan(i)))],
        ]),
      );

    it("recusa o plano novo quando a conta está cheia", async () => {
      accountWith(ACCOUNT_LIMITS.plans);
      const changes = emptyChanges();
      changes.upsert.plans.push(plan(ACCOUNT_LIMITS.plans));
      expect(await saveChanges("u1", changes)).toBe("limit");
    });

    it("aceita o último plano antes do teto", async () => {
      accountWith(ACCOUNT_LIMITS.plans - 1);
      const changes = emptyChanges();
      changes.upsert.plans.push(plan(ACCOUNT_LIMITS.plans));
      expect(await saveChanges("u1", changes)).toBe("saved");
    });

    it("conta acima do teto (dados antigos) continua editando o que já existe", async () => {
      accountWith(ACCOUNT_LIMITS.plans + 5);
      const changes = emptyChanges();
      changes.upsert.plans.push({ ...plan(0), name: "Renomeado" });
      changes.before.plans.push(plan(0));
      expect(await saveChanges("u1", changes)).toBe("saved");
    });

    it("recusa um lote com mais horários que o teto antes de conferir a grade", async () => {
      const insert = accountWith(0);
      const changes = emptyChanges();
      for (let i = 0; i <= ACCOUNT_LIMITS.slots; i++)
        changes.upsert.slots.push({ id: `s${i}`, weekday: 1, startTime: "08:00" });
      expect(await saveChanges("u1", changes)).toBe("limit");
      expect(insert).not.toHaveBeenCalled();
    });
  });
});
