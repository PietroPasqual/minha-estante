import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const carga = vi.hoisted(() => ({ liberar: null }));
vi.mock("../AjudaPublicaConteudo", async () => {
  await new Promise((resolve) => {
    carga.liberar = resolve;
  });
  return {
    default: ({ secao }) => <p>Conteúdo: {secao}</p>,
  };
});
import PortaDeEntrada from "../PortaDeEntrada";
import { _reiniciar } from "../../../lib/armazenamento";

afterEach(cleanup);
it("permite fechar durante a espera e preserva janela, seção e foco quando o conteúdo chega", async () => {
  localStorage.clear();
  _reiniciar();
  render(<PortaDeEntrada />);
  const ajuda = screen.getByRole("button", { name: "Ajuda" });
  const abrir = () => {
    act(() => ajuda.focus());
    fireEvent.click(ajuda);
    return screen.getByRole("dialog", { name: "Ajuda do Estanty" });
  };
  let dialogo = abrir();
  expect(within(dialogo).getByRole("status").textContent).toBe("Carregando ajuda…");
  expect(ajuda.closest("[inert]")).not.toBeNull();
  expect(document.activeElement).toBe(within(dialogo).getByRole("heading", { name: "Ajuda" }));
  fireEvent.keyDown(document, { key: "Tab" });
  expect(document.activeElement).toBe(
    within(dialogo).getByRole("button", { name: "Fechar ajuda" })
  );
  fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
  expect(document.activeElement).toBe(within(dialogo).getByRole("button", { name: "Seus dados" }));
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(ajuda));
  expect(ajuda.closest("[inert]")).toBeNull();

  dialogo = abrir();
  fireEvent.click(within(dialogo).getByRole("button", { name: "Fechar ajuda" }));
  await waitFor(() => expect(document.activeElement).toBe(ajuda));
  expect(screen.queryByRole("dialog")).toBeNull();

  dialogo = abrir();
  fireEvent.click(within(dialogo).getByRole("button", { name: "Seus dados" }));
  const fechar = within(dialogo).getByRole("button", { name: "Fechar ajuda" });
  act(() => fechar.focus());
  await waitFor(() => expect(carga.liberar).toBeTypeOf("function"));
  await act(async () => carga.liberar());
  expect(await within(dialogo).findByText("Conteúdo: dados")).toBeTruthy();
  expect(screen.getByRole("dialog")).toBe(dialogo);
  expect(within(dialogo).getByRole("button", { name: "Fechar ajuda" })).toBe(fechar);
  expect(within(dialogo).queryByRole("status")).toBeNull();
  expect(document.activeElement).toBe(fechar);
  fireEvent.keyDown(document, { key: "Escape" });
  await waitFor(() => expect(document.activeElement).toBe(ajuda));
  expect(ajuda.closest("[inert]")).toBeNull();
});
