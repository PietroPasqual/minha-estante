import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";

const doPerfil = vi.hoisted(() => vi.fn(async () => []));
const moderar = vi.hoisted(() => vi.fn(async (id, status) => ({ id, status })));
const apagar = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../../../services/depoimentoService", () => ({
  doPerfil: (...a) => doPerfil(...a),
  moderar: (...a) => moderar(...a),
  apagar: (...a) => apagar(...a),
  DepoimentosIndisponiveis: class extends Error {},
}));

import { useStore } from "../../../store/useStore";
import DepoimentosCard from "../DepoimentosCard";
import { OCULTOS } from "../modulos";

// ---------- Depoimentos de amigos ----------
// O único bloco do perfil em que o texto NÃO é do dono, e por isso o
// único com três caras: quem visita, o autor, e o dono que modera. A
// lista já chega filtrada pela RLS; o que estes testes guardam é o que
// cada cara faz com o que chegou.

const garantirPerfisDe = vi.fn();
const abrirDenuncia = vi.fn();
const abrirDepoimento = vi.fn();
const mostrarToast = vi.fn();

const d = (id, autor_id, status, texto = `Texto ${id}`) => ({
  id,
  autor_id,
  dono_id: "ana",
  texto,
  status,
  created_at: "2026-09-01T10:00:00.000Z",
  updated_at: "2026-09-01T10:00:00.000Z",
});

const montar = (props = {}, estado = {}) => {
  useStore.setState({
    user: { id: "eu" },
    nomes: {
      bia: { nome: "Bia", titulo: "Maratonista", cor: "jade" },
      caio: { nome: "Caio" },
    },
    garantirPerfisDe,
    abrirDenuncia,
    abrirDepoimento,
    mostrarToast,
    depoimentosVersao: 0,
    ...estado,
  });
  return render(<DepoimentosCard dono="ana" nome="Ana" ordem={null} {...props} />);
};

beforeEach(() => {
  vi.clearAllMocks();
  doPerfil.mockResolvedValue([]);
  moderar.mockImplementation(async (id, status) => ({ ...d(id, "bia", status) }));
});
afterEach(cleanup);

describe("quem visita", () => {
  it("vê os aprovados, com quem escreveu e o selo dela", async () => {
    doPerfil.mockResolvedValue([d("1", "bia", "aprovado", "Leitora incansável.")]);
    montar();
    await waitFor(() => expect(screen.getByText("Leitora incansável.")).toBeTruthy());
    expect(screen.getByText("Bia")).toBeTruthy();
    expect(screen.getByText("Maratonista")).toBeTruthy();
    // Os nomes de quem escreveu são pedidos em lote — num efeito que
    // roda depois da lista chegar, e por isso dentro de um `waitFor`:
    // sem ele, a suíte inteira sob carga às vezes conferia antes.
    await waitFor(() => expect(garantirPerfisDe).toHaveBeenCalledWith(["bia"]));
  });

  it("cada depoimento tem o seu Denunciar, com nome acessível", async () => {
    doPerfil.mockResolvedValue([d("1", "bia", "aprovado"), d("2", "caio", "aprovado")]);
    montar();
    await waitFor(() => expect(screen.getByText("Texto 1")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Denunciar o depoimento de Caio" }));
    expect(abrirDenuncia).toHaveBeenCalledWith(
      expect.objectContaining({ tipo: "depoimento", alvoId: "2" })
    );
  });

  // O que chega aprovado é o que a RLS deixou passar; a tela não
  // desenha estado nenhum além dele para quem visita — e não há aba.
  it("não desenha abas nem botões de moderação", async () => {
    doPerfil.mockResolvedValue([d("1", "bia", "aprovado")]);
    montar();
    await waitFor(() => expect(screen.getByText("Texto 1")).toBeTruthy());
    expect(screen.queryByRole("tab")).toBe(null);
    expect(screen.queryByRole("button", { name: /Aprovar/ })).toBe(null);
  });

  it("sem nada aprovado e sem poder escrever, o bloco nem existe", async () => {
    const { container } = montar();
    await waitFor(() => expect(doPerfil).toHaveBeenCalledWith("ana"));
    expect(container.textContent).toBe("");
  });

  it("amigo sem nada aprovado vê o convite para escrever", async () => {
    montar({ podeEscrever: true });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Escrever um depoimento" })).toBeTruthy()
    );
    fireEvent.click(screen.getByRole("button", { name: "Escrever um depoimento" }));
    expect(abrirDepoimento).toHaveBeenCalledWith({ donoId: "ana", nome: "Ana", existente: null });
  });
});

describe("o autor", () => {
  it("vê o próprio pendente, com o estado escrito, e pode reescrever ou apagar", async () => {
    doPerfil.mockResolvedValue([d("9", "eu", "pendente", "Meu texto")]);
    montar({ podeEscrever: true });
    await waitFor(() => expect(screen.getByText("Meu texto")).toBeTruthy());
    expect(screen.getByText(/Esperando aprovação/)).toBeTruthy();
    // já escreveu: o botão de escrever some, o de reescrever aparece
    expect(screen.queryByRole("button", { name: "Escrever um depoimento" })).toBe(null);
    fireEvent.click(screen.getByRole("button", { name: "Reescrever" }));
    expect(abrirDepoimento).toHaveBeenCalledWith(
      expect.objectContaining({ donoId: "ana", existente: expect.objectContaining({ id: "9" }) })
    );
    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
    await waitFor(() => expect(apagar).toHaveBeenCalledWith("9"));
    await waitFor(() => expect(screen.queryByText("Meu texto")).toBe(null));
  });

  it("o recusado continua visível para o autor, e diz que foi recusado", async () => {
    doPerfil.mockResolvedValue([d("9", "eu", "recusado", "Meu texto")]);
    montar({ podeEscrever: true });
    await waitFor(() => expect(screen.getByText("Meu texto")).toBeTruthy());
    expect(screen.getByText(/Recusado/)).toBeTruthy();
  });
});

describe("o dono", () => {
  const lista = [
    d("1", "bia", "aprovado", "Aprovado da Bia"),
    d("2", "caio", "pendente", "Pendente do Caio"),
    d("3", "bia", "recusado", "Recusado antigo"),
  ];

  it("vê as abas com a contagem, e a de pendentes pede ação", async () => {
    doPerfil.mockResolvedValue(lista);
    montar({ meu: true });
    await waitFor(() => expect(screen.getByRole("tab", { name: "Pendentes (1)" })).toBeTruthy());
    expect(screen.getByRole("tab", { name: "Aprovados (1)" }).getAttribute("aria-selected")).toBe(
      "true"
    );
    expect(screen.getByText("Aprovado da Bia")).toBeTruthy();
    expect(screen.queryByText("Pendente do Caio")).toBe(null);

    fireEvent.click(screen.getByRole("tab", { name: "Pendentes (1)" }));
    expect(screen.getByText("Pendente do Caio")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Aprovar o depoimento de Caio" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Recusar o depoimento de Caio" })).toBeTruthy();
  });

  it("aprovar manda só o status e move a linha para os aprovados", async () => {
    doPerfil.mockResolvedValue(lista);
    montar({ meu: true });
    await waitFor(() => expect(screen.getByRole("tab", { name: "Pendentes (1)" })).toBeTruthy());
    fireEvent.click(screen.getByRole("tab", { name: "Pendentes (1)" }));
    fireEvent.click(screen.getByRole("button", { name: "Aprovar o depoimento de Caio" }));
    await waitFor(() => expect(moderar).toHaveBeenCalledWith("2", "aprovado"));
    await waitFor(() => expect(screen.getByRole("tab", { name: "Aprovados (2)" })).toBeTruthy());
    expect(mostrarToast).toHaveBeenCalledWith("Depoimento aprovado.");
  });

  it("recusado e escondido ficam numa aba própria, de onde dá para aprovar", async () => {
    doPerfil.mockResolvedValue(lista);
    montar({ meu: true });
    await waitFor(() => expect(screen.getByRole("tab", { name: "Guardados (1)" })).toBeTruthy());
    fireEvent.click(screen.getByRole("tab", { name: "Guardados (1)" }));
    const item = screen.getByText("Recusado antigo").closest("li");
    expect(within(item).getByRole("button", { name: /Aprovar/ })).toBeTruthy();
  });

  it("o aprovado tem Esconder, e o toast diz o que houve quando o banco recusa", async () => {
    doPerfil.mockResolvedValue(lista);
    moderar.mockRejectedValue(new Error("Só amigos podem escrever um depoimento."));
    montar({ meu: true });
    await waitFor(() => expect(screen.getByText("Aprovado da Bia")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Esconder o depoimento de Bia" }));
    await waitFor(() =>
      expect(mostrarToast).toHaveBeenCalledWith(expect.stringMatching(/Só amigos/))
    );
    // a linha não mudou
    expect(screen.getByText("Aprovado da Bia")).toBeTruthy();
  });

  it("sem nada, o bloco fica e explica de onde vêm os depoimentos", async () => {
    montar({ meu: true });
    await waitFor(() => expect(screen.getByText(/Ninguém escreveu ainda/)).toBeTruthy());
    expect(screen.getByRole("heading", { name: "Depoimentos" })).toBeTruthy();
  });
});

describe("quando o bloco nem é pedido", () => {
  it("com o módulo desligado", () => {
    montar({ ordem: [OCULTOS, "depoimentos"], meu: true });
    expect(doPerfil).not.toHaveBeenCalled();
  });

  // O modal grava fora desta árvore; o contador da loja é o aviso.
  it("relê a lista quando o modal avisa que gravou", async () => {
    montar({ meu: true });
    await waitFor(() => expect(doPerfil).toHaveBeenCalledTimes(1));
    useStore.setState({ depoimentosVersao: 1 });
    await waitFor(() => expect(doPerfil).toHaveBeenCalledTimes(2));
  });

  // Carimbo do dono: a resposta de Ana não pinta o perfil de Bruno.
  it("a resposta atrasada de um perfil não cai no outro", async () => {
    let responder;
    doPerfil.mockImplementation(() => new Promise((r) => (responder = r)));
    const { rerender } = montar({ meu: true });
    const responderAna = responder;
    rerender(<DepoimentosCard dono="bruno" nome="Bruno" ordem={null} meu />);
    responderAna([d("1", "bia", "aprovado", "Sobre a Ana")]);
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByText("Sobre a Ana")).toBe(null);
  });
});
