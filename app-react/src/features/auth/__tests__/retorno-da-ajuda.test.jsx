import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const carga = vi.hoisted(() => ({ liberar: null }));
vi.mock("../AjudaPublica", async () => {
  await new Promise((resolve) => {
    carga.liberar = resolve;
  });
  return {
    default: ({ aoFechar }) => <button onClick={aoFechar}>Fechar ajuda de teste</button>,
  };
});
import PortaDeEntrada from "../PortaDeEntrada";
import { _reiniciar } from "../../../lib/armazenamento";

afterEach(cleanup);
it("devolve o foco ao botão mesmo quando o inert o remove antes de a ajuda terminar de carregar", async () => {
  localStorage.clear();
  _reiniciar();
  render(<PortaDeEntrada />);
  const ajuda = screen.getByRole("button", { name: "Ajuda" });
  ajuda.focus();
  fireEvent.click(ajuda);
  expect(screen.getByText("Carregando ajuda…")).toBeTruthy();
  // JSDOM não implementa o efeito de inert sobre o foco do navegador.
  ajuda.blur();
  expect(document.activeElement).toBe(document.body);
  await waitFor(() => expect(carga.liberar).toBeTypeOf("function"));
  carga.liberar();
  const fechar = await screen.findByRole("button", { name: "Fechar ajuda de teste" });
  fechar.focus();
  fireEvent.click(fechar);
  await waitFor(() => expect(document.activeElement).toBe(ajuda));
  expect(ajuda.closest("[inert]")).toBeNull();
});
