import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, waitFor, screen } from "@testing-library/react";

const nomesDe = vi.hoisted(() => vi.fn(async () => ({})));
vi.mock("../../../services/socialService", () => ({ nomesDe: (...a) => nomesDe(...a) }));

import { useStore } from "../../../store/useStore";
import BloqueadosCard from "../BloqueadosCard";

const desbloquearPessoa = vi.fn(async () => true);

const montar = (p = {}) =>
  useStore.setState({ bloqueados: new Set(["u2"]), nomes: {}, desbloquearPessoa, ...p });

beforeEach(() => {
  nomesDe.mockClear();
  nomesDe.mockResolvedValue({});
  desbloquearPessoa.mockClear();
  desbloquearPessoa.mockResolvedValue(true);
  montar();
});
afterEach(cleanup);

describe("a lista de bloqueados", () => {
  // ---------- por que esta tela é o ÚNICO caminho ----------
  // Assim que o bloqueio existe, a RLS esconde a pessoa: o perfil dela
  // não abre mais, a busca por @nick não a acha, e o menu "⋯" onde
  // estava o botão some junto. Sem esta lista, bloquear seria porta de
  // mão única. É a razão de o card existir, e o teste que a guarda.
  it("oferece o desbloquear, que não existe em mais lugar nenhum", async () => {
    render(<BloqueadosCard />);
    fireEvent.click(screen.getByRole("button", { name: "Desbloquear" }));
    await waitFor(() => expect(desbloquearPessoa).toHaveBeenCalledWith("u2"));
  });

  it("mostra o nome quando dá para saber", async () => {
    montar({ nomes: { u2: { nome: "Beto", nick: "beto" } } });
    render(<BloqueadosCard />);
    expect(screen.getByText("Beto")).toBeTruthy();
  });

  // O nome vem de `perfis`, e as políticas de `perfis` escondem o
  // bloqueado — então às vezes ele simplesmente não vem. Uma linha em
  // branco deixaria a pessoa sem saber qual botão é de quem.
  it("sem o nome, ainda dá para saber qual linha é qual", () => {
    const { container } = render(<BloqueadosCard />);
    expect(container.textContent).toMatch(/Pessoa bloqueada/);
    expect(container.textContent).toMatch(/id u2/);
  });

  // Guardar o nome dentro da tabela `bloqueios` resolveria a estética e
  // criaria uma cópia do nome de alguém num lugar que essa pessoa não
  // controla nem corrige. O card busca por fora, de propósito.
  it("busca o nome por fora, e a falha não derruba a lista", async () => {
    nomesDe.mockRejectedValue(new Error("sem perfil"));
    const { container } = render(<BloqueadosCard />);
    await waitFor(() => expect(nomesDe).toHaveBeenCalledWith(["u2"]));
    expect(screen.getByRole("button", { name: "Desbloquear" })).toBeTruthy();
    expect(container.textContent).toMatch(/Pessoa bloqueada/);
  });

  // Um cartão dizendo "você não bloqueou ninguém" é ruído numa aba que
  // já é longa. Quem nunca bloqueou não precisa saber que dá.
  it("some quando não há ninguém bloqueado", () => {
    montar({ bloqueados: new Set() });
    const { container } = render(<BloqueadosCard />);
    expect(container.innerHTML).toBe("");
  });

  it("e some enquanto ainda não carregou", () => {
    montar({ bloqueados: null });
    const { container } = render(<BloqueadosCard />);
    expect(container.innerHTML).toBe("");
  });

  // A decisão registrada no supabase/bloqueio.sql, dita na tela: quem
  // desbloqueia não recupera a amizade.
  it("avisa que a amizade e o seguir não voltam", () => {
    const { container } = render(<BloqueadosCard />);
    expect(container.textContent).toMatch(/não voltam/i);
  });
});
