import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

const escrever = vi.hoisted(() => vi.fn(async () => ({ id: "d1" })));
const editar = vi.hoisted(() => vi.fn(async () => ({ id: "d1" })));
vi.mock("../../../services/depoimentoService", () => ({
  escrever: (...a) => escrever(...a),
  editar: (...a) => editar(...a),
  DepoimentosIndisponiveis: class extends Error {
    constructor() {
      super("Os depoimentos precisam da migração do banco (supabase/depoimentos.sql).");
    }
  },
}));

import { useStore } from "../../../store/useStore";
import EscreverDepoimentoModal from "../EscreverDepoimentoModal";
import { LIMITE_DEPOIMENTO } from "../../../lib/depoimentos";

const fecharDepoimento = vi.fn();
const marcarDepoimentosMudaram = vi.fn();
const mostrarToast = vi.fn();

const montar = (alvo = { donoId: "ana", nome: "Ana", existente: null }) => {
  useStore.setState({
    user: { id: "eu" },
    depoimentoAberto: alvo,
    fecharDepoimento,
    marcarDepoimentosMudaram,
    mostrarToast,
  });
  return render(<EscreverDepoimentoModal />);
};

const campo = () => screen.getByLabelText(/O que você quer dizer sobre Ana/);
const digitar = (v) => fireEvent.change(campo(), { target: { value: v } });
const enviar = () => fireEvent.click(screen.getByRole("button", { name: /^Enviar/ }));

beforeEach(() => {
  vi.clearAllMocks();
  escrever.mockResolvedValue({ id: "d1" });
});
afterEach(cleanup);

describe("escrever", () => {
  it("não desenha nada sem alvo", () => {
    montar(null);
    expect(document.querySelector(".modal")).toBe(null);
  });

  it("é um diálogo com nome, e diz que o dono aprova antes", () => {
    const { container } = montar();
    const m = container.querySelector(".modal");
    expect(m.getAttribute("role")).toBe("dialog");
    expect(m.getAttribute("aria-label")).toBe("Escrever depoimento");
    expect(container.textContent).toMatch(/depois que for aprovado/);
  });

  it("manda o texto para o perfil certo, avisa e fecha", async () => {
    montar();
    digitar("Leitora incansável.");
    enviar();
    await waitFor(() => expect(escrever).toHaveBeenCalledWith("eu", "ana", "Leitora incansável."));
    expect(marcarDepoimentosMudaram).toHaveBeenCalled();
    expect(mostrarToast).toHaveBeenCalledWith(expect.stringMatching(/depois que Ana aprovar/));
    expect(fecharDepoimento).toHaveBeenCalled();
  });

  it("vazio não envia: o botão nem liga", () => {
    montar();
    expect(screen.getByRole("button", { name: "Enviar" }).disabled).toBe(true);
    digitar("   ");
    expect(screen.getByRole("button", { name: "Enviar" }).disabled).toBe(true);
    expect(escrever).not.toHaveBeenCalled();
  });

  it("o campo para no teto do banco", () => {
    montar();
    expect(Number(campo().getAttribute("maxlength"))).toBe(LIMITE_DEPOIMENTO);
  });

  it("o contador só aparece perto do fim", () => {
    montar();
    digitar("curto");
    expect(screen.queryByText(/caracteres restantes/)).toBe(null);
    digitar("x".repeat(LIMITE_DEPOIMENTO - 10));
    expect(screen.getByText("10 caracteres restantes")).toBeTruthy();
  });

  // O mesmo filtro dos comentários: recusa ANTES de gravar.
  it("palavrão é barrado no modal, sem ir ao banco", () => {
    montar();
    digitar("que merda de gosto");
    enviar();
    expect(screen.getByRole("alert").textContent).toMatch(/não é permitido/);
    expect(escrever).not.toHaveBeenCalled();
  });

  // ---------- o erro fica no modal, e o texto também ----------
  it("a recusa do banco vira frase no modal, e o texto não some", async () => {
    escrever.mockRejectedValue(new Error("Você já escreveu um depoimento para esta pessoa."));
    montar();
    digitar("de novo");
    enviar();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/já escreveu/));
    expect(campo().value).toBe("de novo");
    expect(fecharDepoimento).not.toHaveBeenCalled();
  });

  it("sem a migração, diz qual arquivo falta em vez de 'erro ao salvar'", async () => {
    const { DepoimentosIndisponiveis } = await import("../../../services/depoimentoService");
    escrever.mockRejectedValue(new DepoimentosIndisponiveis());
    montar();
    digitar("oi");
    enviar();
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toMatch(/supabase\/depoimentos\.sql/)
    );
  });
});

describe("reescrever", () => {
  const existente = { id: "d9", texto: "Antigo", status: "aprovado" };

  it("nasce com o texto de antes e edita pelo id", async () => {
    montar({ donoId: "ana", nome: "Ana", existente });
    expect(campo().value).toBe("Antigo");
    expect(screen.getByRole("heading", { name: "Reescrever o depoimento" })).toBeTruthy();
    digitar("Novo");
    fireEvent.click(screen.getByRole("button", { name: "Enviar de novo" }));
    await waitFor(() => expect(editar).toHaveBeenCalledWith("d9", "Novo"));
    expect(escrever).not.toHaveBeenCalled();
    // e avisa que o "sim" do dono vai ter de ser dado de novo
    expect(mostrarToast).toHaveBeenCalledWith(expect.stringMatching(/aprovar de novo/));
  });
});
