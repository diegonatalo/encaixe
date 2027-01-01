import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/constants";
import type { StudioChanges, StudioState } from "@/lib/studio-changes";
import { createStudioStore, RELOAD_EVERY_MS, RETRY_DELAYS_MS, STUCK_AFTER, type SaveResult } from "@/lib/studio-store";

const initial: StudioState = {
  settings: DEFAULT_SETTINGS,
  plans: [],
  slots: [],
  students: [],
  bookings: [],
  blockedPeriods: [],
  payments: [],
  services: [],
  professionals: [],
  appointments: [],
  standings: [],
  queue: [],
};

const slot = (id: string) => ({ id, weekday: 1 as const, startTime: "08:00" });

describe("createStudioStore", () => {
  it("muda a tela na hora e salva só o que mudou", async () => {
    const save = vi.fn(async () => {});
    const store = createStudioStore(initial, save);
    store.update((s) => ({ ...s, slots: [slot("s1")] }));
    expect(store.getState().slots).toHaveLength(1);
    expect(store.getStatus().saving).toBe(true);
    await store.flush();
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]).toEqual([expect.objectContaining({ upsert: expect.objectContaining({ slots: [slot("s1")] }) })]);
    expect(store.getStatus()).toEqual({ saving: false, failed: null, stuck: false, refused: null });
  });

  it("não chama o servidor quando nada mudou", async () => {
    const save = vi.fn(async () => {});
    const store = createStudioStore(initial, save);
    store.update((s) => ({ ...s }));
    await store.flush();
    expect(save).not.toHaveBeenCalled();
  });

  it("salva uma mudança de cada vez, na ordem em que aconteceram", async () => {
    const order: string[] = [];
    let release: () => void = () => {};
    const save = vi.fn((changes: StudioChanges) => {
      const id = changes.upsert.slots[0]?.id ?? changes.remove.slots[0];
      order.push(`start ${id}`);
      return id === "s1"
        ? new Promise<void>((resolve) => {
            release = () => {
              order.push("end s1");
              resolve();
            };
          })
        : Promise.resolve();
    });
    const store = createStudioStore(initial, save);
    store.update((s) => ({ ...s, slots: [slot("s1")] }));
    store.update((s) => ({ ...s, slots: [...s.slots, slot("s2")] }));
    await Promise.resolve();
    expect(order).toEqual(["start s1"]);
    release();
    await store.flush();
    expect(order).toEqual(["start s1", "end s1", "start s2"]);
  });

  it("avisa quando outro aparelho mudou o mesmo dado", async () => {
    const store = createStudioStore(initial, async () => "conflict" as const);
    store.update((s) => ({ ...s, slots: [slot("s1")] }));
    await store.flush();
    expect(store.getStatus()).toEqual({ saving: false, failed: null, stuck: false, refused: "conflict" });
  });

  it.each(["full", "limit", "invalid"] as const)("guarda o motivo da recusa (%s)", async (result) => {
    const store = createStudioStore(initial, async () => result);
    store.update((s) => ({ ...s, slots: [slot("s1")] }));
    await store.flush();
    expect(store.getStatus()).toEqual({ saving: false, failed: null, stuck: false, refused: result });
  });

  it("avisa quem está ouvindo", () => {
    const store = createStudioStore(initial, async () => {});
    const listener = vi.fn();
    const stop = store.subscribe(listener);
    store.update((s) => ({ ...s, slots: [slot("s1")] }));
    expect(listener).toHaveBeenCalled();
    stop();
    listener.mockClear();
    store.update((s) => ({ ...s, slots: [] }));
    expect(listener).not.toHaveBeenCalled();
  });
});

const addSlot = (id: string) => (s: StudioState): StudioState => ({ ...s, slots: [...s.slots, slot(id)] });

describe("createStudioStore: rede instável", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  /** Um servidor que responde o que estiver em `answers` (um erro é falta de rede) e depois grava. */
  const server = (...answers: (SaveResult | Error)[]) => {
    const sent: string[] = [];
    const save = async (changes: StudioChanges) => {
      sent.push(changes.upsert.slots.map((s) => s.id).join());
      const answer = answers.shift() ?? "saved";
      if (answer instanceof Error) throw answer;
      return answer;
    };
    return { save, sent };
  };
  const offline = () => new Error("sem rede");

  it("a mudança que falhou é enviada de novo pelo botão, antes das seguintes", async () => {
    const { save, sent } = server(offline());
    const store = createStudioStore(initial, save);
    store.update(addSlot("s1"));
    await store.flush();
    expect(store.getStatus()).toEqual({ saving: true, failed: "network", stuck: false, refused: null });

    store.update(addSlot("s2"));
    await store.flush();
    expect(sent).toEqual(["s1"]);

    store.retryNow();
    await store.flush();
    expect(sent).toEqual(["s1", "s1", "s2"]);
    expect(store.getStatus()).toEqual({ saving: false, failed: null, stuck: false, refused: null });
  });

  it("tenta sozinha, com esperas crescentes, e não envia duas vezes depois de salvar", async () => {
    const { save, sent } = server(offline(), offline());
    const store = createStudioStore(initial, save);
    store.update(addSlot("s1"));
    await store.flush();
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0]);
    expect(sent).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[1] - 1);
    expect(sent).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(sent).toHaveLength(3);
    expect(store.getStatus().saving).toBe(false);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(sent).toHaveLength(3);
  });

  it("tentar de novo com um envio em andamento não envia em dobro", async () => {
    let release = () => {};
    const save = vi.fn(() => new Promise<void>((resolve) => (release = resolve)));
    const store = createStudioStore(initial, save);
    store.update(addSlot("s1"));
    await Promise.resolve();
    store.retryNow();
    store.retryNow();
    release();
    await store.flush();
    expect(save).toHaveBeenCalledTimes(1);
  });

  it.each(["busy", "signed-out"] as const)("%s espera na fila em vez de perder a mudança", async (answer) => {
    const { save, sent } = server(answer);
    const store = createStudioStore(initial, save);
    store.update(addSlot("s1"));
    await store.flush();
    expect(store.getStatus()).toEqual({ saving: true, failed: answer, stuck: false, refused: null });
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0]);
    expect(sent).toEqual(["s1", "s1"]);
    expect(store.getStatus().saving).toBe(false);
  });

  it("conflito depois da falha pede recarga e não é repetido", async () => {
    const { save, sent } = server(offline(), "conflict");
    const store = createStudioStore(initial, save);
    store.update(addSlot("s1"));
    await store.flush();
    store.retryNow();
    await store.flush();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(sent).toHaveLength(2);
    expect(store.getStatus()).toEqual({ saving: false, failed: null, stuck: false, refused: "conflict" });
  });

  it("avisa quando a mesma mudança falha vezes seguidas", async () => {
    const { save } = server(...Array.from({ length: STUCK_AFTER }, offline));
    const store = createStudioStore(initial, save);
    store.update(addSlot("s1"));
    await store.flush();
    for (let i = 1; i < STUCK_AFTER; i++) {
      expect(store.getStatus().stuck).toBe(false);
      store.retryNow();
      await store.flush();
    }
    expect(store.getStatus().stuck).toBe(true);
  });
});

describe("createStudioStore: outro aparelho", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const fromOther = addSlot("outro")(initial);

  it("traz o que o outro gravou, no máximo a cada janela", async () => {
    const load = vi.fn(async () => fromOther);
    const store = createStudioStore(initial, async () => {}, load);
    await store.reload();
    expect(load).not.toHaveBeenCalled();
    vi.advanceTimersByTime(RELOAD_EVERY_MS);
    await store.reload();
    expect(store.getState()).toBe(fromOther);
    await store.reload();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("não troca os dados embaixo de um rascunho aberto", async () => {
    const load = vi.fn(async () => fromOther);
    const store = createStudioStore(initial, async () => {}, load);
    vi.advanceTimersByTime(RELOAD_EVERY_MS);
    store.hold("record", true);
    await store.reload();
    expect(load).not.toHaveBeenCalled();
    store.hold("record", false);
    await store.reload();
    expect(store.getState()).toBe(fromOther);
  });

  it("esquece o que foi digitado quando o formulário fecha, e não quando ele ainda não abriu", () => {
    const store = createStudioStore(initial, async () => {});
    store.keep("plan", "draft", "3x");
    store.hold("plan", false);
    expect(store.getKept("plan", "draft")).toBe("3x");
    store.hold("plan", true);
    store.hold("record", false);
    expect(store.isKept("plan", "draft")).toBe(true);
    store.hold("plan", false);
    expect(store.isKept("plan", "draft")).toBe(false);
  });

  it("descarta a leitura se algo mudou aqui no meio dela", async () => {
    let finish: (state: StudioState) => void = () => {};
    const store = createStudioStore(initial, async () => {}, () => new Promise((resolve) => (finish = resolve)));
    vi.advanceTimersByTime(RELOAD_EVERY_MS);
    const reading = store.reload();
    store.update(addSlot("daqui"));
    await store.flush();
    finish(fromOther);
    await reading;
    expect(store.getState().slots.map((s) => s.id)).toEqual(["daqui"]);
  });

  it("não lê com algo por salvar nem depois de uma recusa, para a pessoa poder copiar o que escreveu", async () => {
    const load = vi.fn(async () => fromOther);
    const store = createStudioStore(initial, async () => "conflict" as const, load);
    vi.advanceTimersByTime(RELOAD_EVERY_MS);
    store.update(addSlot("daqui"));
    await store.reload();
    await store.flush();
    await store.reload();
    expect(load).not.toHaveBeenCalled();
  });

  it.each([
    ["outra conta entrou", async () => null],
    ["sem rede", async () => Promise.reject(new Error("sem rede"))],
  ])("fica com o que tem quando não dá para ler (%s)", async (_, load) => {
    const store = createStudioStore(initial, async () => {}, load);
    vi.advanceTimersByTime(RELOAD_EVERY_MS);
    await store.reload();
    expect(store.getState()).toBe(initial);
  });
});
