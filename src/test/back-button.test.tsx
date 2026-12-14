import { StrictMode, type ReactNode } from "react";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useBackButton } from "@/hooks/use-back-button";

beforeEach(() => {
  window.history.replaceState({}, "", "/arquivos");
});
afterEach(async () => {
  cleanup();
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 30)); });
});

describe("Retorno das telas abertas", () => {
  it("adiciona uma etapa só uma vez mesmo com efeitos repetidos e volta para Arquivos", async () => {
    const close = vi.fn();
    const before = window.history.length;
    const wrapper = ({ children }: { children: ReactNode }) => <StrictMode>{children}</StrictMode>;
    renderHook(() => useBackButton(true, close), { wrapper });
    await act(async () => { await Promise.resolve(); });
    expect(window.history.length).toBe(before + 1);
    act(() => window.history.back());
    await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
    expect(window.location.pathname).toBe("/arquivos");
  });

  it("fecha primeiro o resultado e depois a seleção mantendo a mesma tela", async () => {
    const selectionBack = vi.fn();
    const resultBack = vi.fn();
    const hook = renderHook(({ result }) => {
      useBackButton(true, selectionBack);
      useBackButton(result, resultBack);
    }, { initialProps: { result: true } });
    act(() => window.history.back());
    await waitFor(() => expect(resultBack).toHaveBeenCalledTimes(1));
    expect(selectionBack).not.toHaveBeenCalled();
    hook.rerender({ result: false });
    await act(async () => { await Promise.resolve(); });
    act(() => window.history.back());
    await waitFor(() => expect(selectionBack).toHaveBeenCalledTimes(1));
    expect(window.location.pathname).toBe("/arquivos");
  });
});
