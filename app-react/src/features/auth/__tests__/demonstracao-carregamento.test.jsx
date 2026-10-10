import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import PortaDeEntrada from "../PortaDeEntrada";
import { _reiniciar } from "../../../lib/armazenamento";
import { useStore } from "../../../store/useStore";

const carga = vi.hoisted(() => {
  let liberar, concluir;
  const espera = new Promise((resolve) => (liberar = resolve));
  const terminou = new Promise((resolve) => (concluir = resolve));
  return { espera, terminou, liberar, concluir };
});
vi.mock("../Demonstracao", async () => {
  await carga.espera;
  const modulo = await vi.importActual("../Demonstracao");
  carga.concluir();
  return modulo;
});
afterEach(cleanup);

it("mantém a apresentação utilizável, cancela a espera e respeita o destino escolhido", async () => {
  localStorage.clear();
  _reiniciar();
  const obras = useStore.getState().obras;
  render(<PortaDeEntrada />);
  const experimentar = () => screen.getByRole("button", { name: "Experimentar uma estante" });
  const abrir = async () => {
    const botao = experimentar();
    act(() => botao.focus());
    fireEvent.click(botao);
    await screen.findByRole("button", { name: "Carregando… · Cancelar" });
    expect(screen.getByRole("status").textContent).toBe("Carregando demonstração…");
    return botao;
  };
  const abridor = await abrir();
  expect(document.getElementById("apresentacao-view")).not.toBeNull();
  expect(document.activeElement).toBe(abridor);
  fireEvent.click(screen.getByRole("button", { name: "Carregando… · Cancelar" }));
  await waitFor(() => expect(experimentar()).toBe(abridor));
  expect(document.activeElement).toBe(abridor);
  expect(screen.queryByText("Carregando demonstração…")).toBeNull();

  await abrir();
  const ajuda = screen.getByRole("button", { name: "Ajuda", exact: true });
  act(() => ajuda.focus());
  fireEvent.click(ajuda);
  const dialogo = await screen.findByRole("dialog", { name: "Ajuda do Estanty" });
  await waitFor(() => expect(screen.queryByText("Carregando demonstração…")).toBeNull());
  fireEvent.click(within(dialogo).getByRole("button", { name: "Fechar ajuda" }));
  expect(document.activeElement).toBe(ajuda);

  await abrir();
  fireEvent.click(screen.getByRole("button", { name: "Já tenho conta" }));
  expect(screen.getByRole("heading", { name: "Entrar", exact: true })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Voltar/ }));
  await abrir();
  fireEvent.click(screen.getAllByRole("button", { name: "Criar conta", exact: true })[0]);
  expect(screen.getByRole("heading", { name: "Criar conta", exact: true })).toBeTruthy();
  const email = screen.getByLabelText("Email");
  fireEvent.change(email, { target: { value: "leitor@example.com" } });
  act(() => email.focus());
  await act(async () => {
    carga.liberar();
    await carga.terminou;
  });
  expect(document.getElementById("demonstracao-view")).toBeNull();
  expect(screen.getByLabelText("Email")).toBe(email);
  expect(email.value).toBe("leitor@example.com");
  expect(document.activeElement).toBe(email);

  fireEvent.click(screen.getByRole("button", { name: /Voltar/ }));
  fireEvent.click(experimentar());
  const titulo = await screen.findByRole("heading", { name: "Sua estante de exemplo." });
  expect(document.activeElement).toBe(titulo);
  fireEvent.click(screen.getByRole("button", { name: /Voltar/ }));
  expect(document.activeElement).toBe(experimentar());
  expect(useStore.getState().obras).toBe(obras);
  expect(localStorage.length).toBe(0);
});
