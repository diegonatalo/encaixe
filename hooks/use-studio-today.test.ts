import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useStudioToday } from "@/hooks/use-studio-today";

afterEach(() => vi.useRealTimers());

describe("useStudioToday", () => {
  it("devolve a data no fuso do estúdio e vira o dia com o app aberto", () => {
    // 23:59:30 em Brasília (UTC−3)
    vi.useFakeTimers({ now: new Date(Date.UTC(2026, 2, 2, 2, 59, 30)) });
    const { result } = renderHook(() => useStudioToday("America/Sao_Paulo"));
    expect(result.current).toBe("2026-03-01");
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(result.current).toBe("2026-03-02");
  });

  it("acompanha a troca de fuso", () => {
    vi.useFakeTimers({ now: new Date(Date.UTC(2026, 2, 2, 2, 30)) });
    const { result, rerender } = renderHook(({ zone }) => useStudioToday(zone), {
      initialProps: { zone: "America/Sao_Paulo" },
    });
    expect(result.current).toBe("2026-03-01");
    rerender({ zone: "America/Noronha" });
    expect(result.current).toBe("2026-03-02");
  });
});
