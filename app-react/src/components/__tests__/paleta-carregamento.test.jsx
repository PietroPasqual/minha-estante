import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import PaletaComandos from "../PaletaComandos";

const carregamento = vi.hoisted(() => {
  let concluir;
  const promessa = new Promise((resolve) => {
    concluir = resolve;
  });
  return { promessa, concluir };
});
vi.mock("../PaletaComandosConteudo", async () => {
  await carregamento.promessa;
  return { default: () => <input autoFocus aria-label="Buscar obra ou comando" /> };
});
afterEach(cleanup);

function Tela() {
  const [aberta, setAberta] = useState(false);
  return (
    <>
      <button onClick={() => setAberta(true)}>Abrir busca</button>
      {aberta && <PaletaComandos onClose={() => setAberta(false)} />}
    </>
  );
}

it("permite cancelar a espera e conserva a janela e o retorno do foco ao carregar", async () => {
  render(<Tela />);
  const abridor = screen.getByRole("button", { name: "Abrir busca" });
  const abrir = () => {
    act(() => abridor.focus());
    fireEvent.click(abridor);
  };
  abrir();
  const primeiro = screen.getByRole("dialog", { name: "Buscar e comandos" });
  expect(screen.getByRole("status").textContent).toBe("Carregando busca…");
  expect(document.activeElement).toBe(primeiro);
  expect(fireEvent.keyDown(primeiro, { key: "Tab" })).toBe(false);
  expect(document.activeElement).toBe(primeiro);
  fireEvent.keyDown(primeiro, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(abridor));

  abrir();
  const segundo = screen.getByRole("dialog", { name: "Buscar e comandos" });
  await act(async () => carregamento.concluir());
  const campo = await screen.findByRole("textbox", { name: "Buscar obra ou comando" });
  expect(screen.getByRole("dialog", { name: "Buscar e comandos" })).toBe(segundo);
  expect(screen.queryByRole("status")).toBeNull();
  expect(document.activeElement).toBe(campo);
  fireEvent.keyDown(campo, { key: "Escape" });
  await waitFor(() => expect(document.activeElement).toBe(abridor));
  expect(screen.queryByRole("dialog")).toBeNull();
});
