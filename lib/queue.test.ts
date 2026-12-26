import { describe, expect, it } from "vitest";
import { arrivedAt, estimateQueue, queueOn, validateQueueEntry, waitText } from "@/lib/queue";
import type { Appointment, Professional, QueueEntry, Service } from "@/types/pilates";

const DAY = "2027-01-08"; // sexta
const corte: Service = { id: "corte", name: "Corte", minutes: 40, price: 50 };
const barba: Service = { id: "barba", name: "Barba", minutes: 30, price: 40 };
const caio: Professional = { id: "caio", name: "Caio", weekdays: [5], start: "09:00", end: "12:00", pause: null };
const duda: Professional = { ...caio, id: "duda", name: "Duda" };
const busy = (professionalId: string, start: string, minutes: number): Appointment => ({
  id: `${professionalId}${start}`, date: DAY, start, minutes, professionalId, serviceId: "corte", serviceName: "Corte", price: 50,
  studentId: null, guestName: "Rui", status: "scheduled", standingId: null,
});
const entry = (id: string, more: Partial<QueueEntry> = {}): QueueEntry => ({
  id, date: DAY, arrived: 36_000, serviceId: "corte", professionalId: null, studentId: null, guestName: "Ana", ...more,
});
const day = {
  date: DAY,
  professionals: [caio, duda],
  services: [corte, barba],
  // 10:00: Caio ocupado até 11:00, Duda até 10:20
  items: [busy("caio", "10:00", 60), busy("duda", "09:40", 40)],
  now: 600,
};
const texts = (entries: QueueEntry[], more = {}) =>
  [...estimateQueue(entries, { ...day, ...more }).values()].map(waitText);

describe("fila", () => {
  it("só os do dia, por ordem de chegada", () => {
    const list = [entry("c", { arrived: 36_100 }), entry("b"), entry("a"), entry("d", { date: "2027-01-07" })];
    expect(queueOn(DAY, list).map((q) => q.id)).toEqual(["a", "b", "c"]);
    expect(arrivedAt(entry("a", { arrived: 37_559 }))).toBe("10:25");
  });

  it("a espera desconta quem está na frente", () => {
    expect(texts([entry("a"), entry("b"), entry("c")])).toEqual([
      "Espera de 20 min com Duda",
      "Espera de 1h com Caio",
      "Espera de 1h com Duda",
    ]);
  });

  it("respeita com quem a pessoa quer, e ignora quem saiu da equipe", () => {
    expect(texts([entry("a", { professionalId: "caio" })])).toEqual(["Espera de 1h com Caio"]);
    expect(texts([entry("a", { professionalId: "saiu" })])).toEqual(["Espera de 20 min com Duda"]);
  });

  it("livre agora, sem espaço no dia e serviço excluído", () => {
    expect(texts([entry("a")], { items: [], now: 603 })).toEqual(["Livre agora com Caio"]);
    expect(texts([entry("a"), entry("b", { serviceId: "saiu" })], { now: 690 })).toEqual([
      "Não cabe mais hoje",
      "Não cabe mais hoje",
    ]);
  });

  it("quem não cabe não segura quem vem atrás", () => {
    expect(texts([entry("a"), entry("b", { serviceId: "barba" })], { items: [], now: 690 })).toEqual([
      "Não cabe mais hoje",
      "Livre agora com Caio",
    ]);
  });

  it("confere chegada e pessoa", () => {
    expect(validateQueueEntry(entry("a"))).toBeNull();
    expect(validateQueueEntry(entry("a", { studentId: "x", guestName: null }))).toBeNull();
    for (const bad of [{ arrived: -1 }, { arrived: 86_400 }, { arrived: 1.5 }, { guestName: " " }, { studentId: "x" }])
      expect(validateQueueEntry(entry("a", bad))).toEqual(expect.any(String));
  });
});
