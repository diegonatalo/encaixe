import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StudioProvider } from "@/components/studio-provider";
import { useStudio } from "@/hooks/use-studio";
import { DEFAULT_SETTINGS } from "@/lib/constants";
import type { StudioState } from "@/lib/studio-changes";
import { RELOAD_EVERY_MS, type LoadStudio, type SaveChanges } from "@/lib/studio-store";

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

const Slots = () => {
  const { slots, addSlot } = useStudio();
  return (
    <button type="button" onClick={() => addSlot({ weekday: 1, startTime: "08:00" })}>
      {slots.length} horários
    </button>
  );
};

const setup = (save: SaveChanges, load?: LoadStudio) =>
  render(
    <StudioProvider initialData={initial} account={{ id: "u1", name: "Ana", email: "ana@exemplo.test" }} save={save} load={load}>
      <main id="conteudo" tabIndex={-1}>
        <Slots />
      </main>
    </StudioProvider>,
  );

const isHeld = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

describe("StudioProvider: aviso de salvamento", () => {
  beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("sem rede: avisa, segura a aba e o botão salva sem perder nada", async () => {
    const save = vi.fn<SaveChanges>().mockRejectedValueOnce(new Error("sem rede")).mockResolvedValue("saved");
    setup(save);
    await userEvent.click(screen.getByRole("button", { name: "0 horários" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/a conexão falhou/);
    expect(isHeld()).toBe(true);

    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(isHeld()).toBe(false);
    expect(save.mock.calls[1]).toEqual(save.mock.calls[0]);
    expect(screen.getByRole("button", { name: "1 horários" })).toBeInTheDocument();
    // o botão sumiu com o foco: ele não cai no <body>
    expect(document.getElementById("conteudo")).toHaveFocus();
  });

  it("a rede voltou: salva sozinho", async () => {
    const save = vi.fn<SaveChanges>().mockRejectedValueOnce(new Error("sem rede")).mockResolvedValue("saved");
    setup(save);
    await userEvent.click(screen.getByRole("button", { name: "0 horários" }));
    await screen.findByRole("alert");
    await act(async () => void window.dispatchEvent(new Event("online")));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("conflito continua pedindo para recarregar", async () => {
    setup(async () => "conflict");
    await userEvent.click(screen.getByRole("button", { name: "0 horários" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/mudou em outro aparelho/);
    expect(screen.getByRole("button", { name: "Recarregue a página" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tentar de novo" })).toBeNull();
  });

  it("ao voltar para a aba, mostra o que o outro aparelho gravou", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    setup(async () => "saved", async () => ({ ...initial, slots: [{ id: "s1", weekday: 1, startTime: "08:00" }] }));
    vi.setSystemTime(Date.now() + RELOAD_EVERY_MS);
    await act(async () => void window.dispatchEvent(new Event("focus")));
    expect(screen.getByRole("button", { name: "1 horários" })).toBeInTheDocument();
  });
});
