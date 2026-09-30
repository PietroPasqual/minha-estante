import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

const salvarAparencia = vi.hoisted(() => vi.fn());
vi.mock("../../../services/perfilService", () => ({
  salvarAparencia: (...a) => salvarAparencia(...a),
}));

import { useStore } from "../../../store/useStore";
import LendoAgoraCard from "../config/LendoAgoraCard";
import { OCULTOS } from "../modulos";

// ---------- a escolha do "Lendo agora", em Configurações ----------
// Três respostas para uma pergunta só, e duas colunas do banco por trás.
// O que se prova aqui é que a tela não deixa a costura aparecer: escolher
// uma obra estando escondido liga o bloco de volta, numa gravação só.

const obra = (id, name, extra = {}) => ({
  id,
  name,
  tags: [],
  status: "lendo",
  tipo: "manga",
  chapter: 1,
  cover_url: null,
  updated_at: "2026-01-01T00:00:00Z",
  ...extra,
});

const montar = ({ perfil = {}, obras = [], leituras = [] } = {}) => {
  useStore.setState({
    user: { id: "eu" },
    perfil: { user_id: "eu", lendo_agora: null, ordem_modulos: null, ...perfil },
    obras,
    leituras,
    toast: null,
  });
  return render(<LendoAgoraCard />);
};

// ---------- o controle é um `Escolha`, e não uma fileira de chips ----------
// A fileira virou uma parede numa estante de 58 obras. Estes dois
// ajudantes são a conversa com o controle fechado: ler a resposta de
// agora no botão, e escolher outra abrindo a lista.
const caixa = () => screen.getByRole("button", { name: "O que aparece no Lendo agora" });
const respostaAtual = () => caixa().textContent;
const escolher = (nome) => {
  fireEvent.click(caixa());
  fireEvent.click(screen.getByRole("option", { name: nome }));
};
const toast = () => String(useStore.getState().toast?.msg || "");

beforeEach(() => {
  vi.clearAllMocks();
  salvarAparencia.mockImplementation(async (id, campos) => ({
    ...useStore.getState().perfil,
    ...campos,
  }));
});
afterEach(cleanup);

describe("o que vem marcado", () => {
  it("sem nada escolhido, é a automática", () => {
    montar({ obras: [obra("1", "Berserk")] });
    expect(respostaAtual()).toContain("Automática");
  });

  it("com obra escolhida, é ela", () => {
    montar({ obras: [obra("1", "Berserk")], perfil: { lendo_agora: "1" } });
    expect(respostaAtual()).toContain("Berserk");
  });

  it("escondido, é o 'Não mostrar'", () => {
    montar({
      obras: [obra("1", "Berserk")],
      perfil: { ordem_modulos: [OCULTOS, "lendo-agora"] },
    });
    expect(respostaAtual()).toContain("Não mostrar");
  });

  // Só as que estão em leitura — a fileira responde "o que você está no
  // meio", e a estante inteira ali seria uma parede.
  it("a fileira traz as obras em leitura", () => {
    montar({
      obras: [obra("1", "Berserk"), obra("2", "Duna", { status: "pausado" })],
    });
    fireEvent.click(caixa());
    expect(screen.queryByRole("option", { name: "Duna" })).toBe(null);
  });

  // ...menos a escolhida, que fica mesmo tendo saído de "lendo": sem
  // isso a tela mostraria "Automática" enquanto o banco guarda outra.
  it("a escolhida aparece mesmo fora de 'lendo'", () => {
    montar({
      obras: [obra("1", "Berserk"), obra("2", "Duna", { status: "pausado" })],
      perfil: { lendo_agora: "2" },
    });
    expect(respostaAtual()).toContain("Duna");
  });
});

describe("responder", () => {
  it("escolher uma obra grava o id", async () => {
    montar({ obras: [obra("1", "Berserk")] });
    escolher("Berserk");
    await waitFor(() => expect(salvarAparencia).toHaveBeenCalled());
    expect(salvarAparencia.mock.calls[0][1]).toEqual({ lendo_agora: "1" });
  });

  it("voltar para automática zera o id", async () => {
    montar({ obras: [obra("1", "Berserk")], perfil: { lendo_agora: "1" } });
    escolher("Automática");
    await waitFor(() => expect(salvarAparencia).toHaveBeenCalled());
    expect(salvarAparencia.mock.calls[0][1]).toEqual({ lendo_agora: null });
  });

  it("'Não mostrar' grava a divisa na ordem", async () => {
    montar({ obras: [obra("1", "Berserk")] });
    escolher("Não mostrar");
    await waitFor(() => expect(salvarAparencia).toHaveBeenCalled());
    expect(salvarAparencia.mock.calls[0][1]).toEqual({
      ordem_modulos: [OCULTOS, "lendo-agora"],
    });
  });

  // Ninguém escolhe o que vai aparecer num bloco que não quer ver: as
  // duas colunas vão juntas, numa ida só ao servidor.
  it("escolher uma obra estando escondido liga o bloco de volta", async () => {
    montar({
      obras: [obra("1", "Berserk")],
      perfil: { ordem_modulos: [OCULTOS, "lendo-agora"] },
    });
    escolher("Berserk");
    await waitFor(() => expect(salvarAparencia).toHaveBeenCalled());
    expect(salvarAparencia).toHaveBeenCalledTimes(1);
    expect(salvarAparencia.mock.calls[0][1]).toEqual({
      lendo_agora: "1",
      ordem_modulos: null,
    });
  });

  it("escolher o que já está escolhido não grava nada", async () => {
    montar({ obras: [obra("1", "Berserk")] });
    escolher("Automática");
    expect(salvarAparencia).not.toHaveBeenCalled();
  });
});

describe("a prévia", () => {
  it("diz que obra vai aparecer", () => {
    montar({ obras: [obra("1", "Berserk", { chapter: 12, last_chapter: 48 })] });
    expect(screen.getByText(/Agora aparece: Berserk — Capítulo 12 de 48/)).toBeTruthy();
  });

  it("sem nada em leitura, diz que o bloco não aparece", () => {
    montar({ obras: [obra("1", "Duna", { status: "pausado" })] });
    expect(screen.getByText(/Nada em leitura ainda/)).toBeTruthy();
  });

  // Dizer "vai aparecer X" embaixo de "Não mostrar" marcado seria a tela
  // se contradizendo.
  it("some quando o bloco está desligado", () => {
    montar({
      obras: [obra("1", "Berserk")],
      perfil: { ordem_modulos: [OCULTOS, "lendo-agora"] },
    });
    expect(screen.queryByText(/Agora aparece/)).toBe(null);
  });
});

describe("banco sem a migração", () => {
  it("coluna que não existe manda rodar o SQL", async () => {
    salvarAparencia.mockRejectedValue({ code: "42703", message: "column lendo_agora" });
    montar({ obras: [obra("1", "Berserk")] });
    escolher("Berserk");
    await waitFor(() => expect(toast()).toMatch(/perfil-fase-2\.sql/));
  });

  // 23514 é o CHECK recusando: banco que rodou uma versão ANTERIOR do
  // mesmo arquivo, sem a divisa `ocultos` na lista fechada.
  it("trava do banco recusando a divisa manda rodar o SQL de novo", async () => {
    salvarAparencia.mockRejectedValue({ code: "23514", message: "perfis_ordem_valida" });
    montar({ obras: [obra("1", "Berserk")] });
    escolher("Não mostrar");
    await waitFor(() => expect(toast()).toMatch(/perfil-fase-2\.sql/));
  });

  it("a escolha volta atrás quando a gravação falha", async () => {
    salvarAparencia.mockRejectedValue({ code: "500", message: "boom" });
    montar({ obras: [obra("1", "Berserk")] });
    escolher("Berserk");
    await waitFor(() => expect(toast()).toBe("Não foi possível salvar."));
    expect(useStore.getState().perfil.lendo_agora).toBe(null);
  });
});
