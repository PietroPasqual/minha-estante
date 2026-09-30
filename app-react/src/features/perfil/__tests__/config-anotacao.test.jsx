import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";

vi.mock("../../../services/perfilService", () => ({
  buscarPerfil: vi.fn(async () => null),
  salvarPerfil: vi.fn(async (id, c) => c),
  atualizarConta: vi.fn(async () => {}),
  nickDisponivel: vi.fn(async () => true),
  conferirSenha: vi.fn(async () => true),
  alternarEstantePublica: vi.fn(async () => ({})),
  salvarInscricaoPush: vi.fn(async () => {}),
}));
vi.mock("../../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));

import { useStore } from "../../../store/useStore";
import { CHAVE_NOTAS_NO_CARD } from "../../../store/uiSlice";
import { ler } from "../../../lib/armazenamento";
import { buscarTermos } from "../config/termos";
import { PAINEIS_CONFIG } from "../../../lib/rota";
import PainelAparencia from "../config/PainelAparencia";

const montar = (mostrarNotasNoCard = true) => {
  useStore.setState({ mostrarNotasNoCard });
  return render(<PainelAparencia />);
};

const chave = () => screen.getByRole("button", { name: "Mostrar anotações no card" });

afterEach(cleanup);

// ---------- o interruptor da anotação ----------
// Ele mora em Aparência, junto do tema, porque muda o que se VÊ sem
// mudar o que está guardado. Grava na hora, como o tema: um botão de
// salvar depois de um liga/desliga é pedir confirmação do que a pessoa
// já está olhando.
describe("a chave da anotação em Configurações → Aparência", () => {
  beforeEach(() => useStore.setState({ mostrarNotasNoCard: true }));

  it("nasce marcada, refletindo o padrão ligado", () => {
    montar(true);
    expect(chave().getAttribute("aria-pressed")).toBe("true");
  });

  it("o toque desliga a chave na loja", () => {
    montar(true);
    fireEvent.click(chave());
    expect(useStore.getState().mostrarNotasNoCard).toBe(false);
  });

  it("e liga de volta", () => {
    montar(false);
    expect(chave().getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(chave());
    expect(useStore.getState().mostrarNotasNoCard).toBe(true);
  });

  // Uma preferência que não sobrevive ao recarregamento não é uma
  // preferência: é um gesto que a pessoa refaz toda visita.
  it("o desligamento fica gravado no aparelho", () => {
    montar(true);
    fireEvent.click(chave());
    expect(ler(CHAVE_NOTAS_NO_CARD)).toBe("0");
    fireEvent.click(chave());
    expect(ler(CHAVE_NOTAS_NO_CARD)).toBe("1");
  });

  // O painel promete que desligar não apaga. A frase é a única resposta
  // que a pessoa tem antes de desligar e ir conferir na obra.
  it("o painel diz, antes do toque, que o texto continua guardado", () => {
    montar(true);
    expect(screen.getByText(/continua guardado/i)).toBeTruthy();
  });
});

// ---------- achar a chave sem saber o nome dela ----------
// O app escreve "Anotações" no formulário da obra, mas quem procura
// digita o que chama aquilo — e "comentário" é o que o dono do projeto
// usou ao pedir isto.
describe("a busca do índice encontra a chave", () => {
  it.each(["comentario", "anotação", "nota", "ocultar"])("por %s", (termo) => {
    const achados = buscarTermos(termo, PAINEIS_CONFIG);
    expect(achados.some((t) => t.campo === "g-notas-card")).toBe(true);
  });
});
