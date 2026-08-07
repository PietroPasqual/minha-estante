import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const jaConferiuHoje = vi.hoisted(() => vi.fn(() => false));

vi.mock("../lib/notificacao", async (real) => ({
  ...(await real()),
  jaConferiuHoje: () => jaConferiuHoje(),
  marcarConferidaHoje: vi.fn(),
  avisarNovidades: vi.fn(async () => {}),
}));

import { useStore } from "./useStore";
import { TAG_ARQUIVO } from "../lib/arquivo";

const obra = (id, tipo, status = "lendo", tags = []) => ({
  id,
  name: "Obra " + id,
  tipo,
  status,
  tags,
});

const conferir = vi.fn();

const montar = (obras) => {
  conferir.mockClear();
  useStore.setState({ obras, conferirNovidades: conferir, conferindo: null });
};

// Dispara e deixa passar os 4s que o store espera para a tela carregar.
const rodar = () => {
  useStore.getState().conferirSeNecessario();
  vi.advanceTimersByTime(5000);
  return conferir.mock.calls.length;
};

beforeEach(() => {
  vi.useFakeTimers();
  jaConferiuHoje.mockReturnValue(false);
});
afterEach(() => vi.useRealTimers());

// A porta desta função precisa aceitar os MESMOS tipos que o
// `conferirNovidades` confere. Ela só olhava mangá, e o botão da barra
// escondia a diferença; sem o botão, uma porta mais estreita que a ação
// vira anime sem conferida nenhuma.
describe("quem faz a conferida automática acontecer", () => {
  it("mangá em leitura abre a porta", () => {
    montar([obra("1", "manga")]);
    expect(rodar()).toBe(1);
  });

  it("anime em leitura também abre — era o buraco", () => {
    montar([obra("1", "anime")]);
    expect(rodar()).toBe(1);
  });

  it("série, dorama, filme e livro não abrem: a fonte não cobre", () => {
    for (const tipo of ["serie", "dorama", "filme", "livro"]) {
      montar([obra("1", tipo)]);
      expect(rodar(), tipo).toBe(0);
    }
  });

  it("obra que não está em leitura não abre", () => {
    montar([obra("1", "manga", "finalizado"), obra("2", "anime", "comecar")]);
    expect(rodar()).toBe(0);
  });

  it("arquivada não conta, mesmo sendo mangá em leitura", () => {
    montar([obra("1", "manga", "lendo", [TAG_ARQUIVO])]);
    expect(rodar()).toBe(0);
  });

  it("um anime no meio de obras que não servem já basta", () => {
    montar([obra("1", "filme"), obra("2", "livro"), obra("3", "anime")]);
    expect(rodar()).toBe(1);
  });

  it("estante vazia não confere nada", () => {
    montar([]);
    expect(rodar()).toBe(0);
  });

  // Uma vez por dia: é o que evita gastar as APIs a cada abertura.
  it("já conferiu hoje: não confere de novo", () => {
    jaConferiuHoje.mockReturnValue(true);
    montar([obra("1", "manga")]);
    expect(rodar()).toBe(0);
  });

  // A espera existe para a tela carregar antes; sem ela a conferida
  // competiria com a primeira pintura.
  it("não dispara antes dos 4 segundos", () => {
    montar([obra("1", "manga")]);
    useStore.getState().conferirSeNecessario();
    vi.advanceTimersByTime(3000);
    expect(conferir).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2000);
    expect(conferir).toHaveBeenCalledTimes(1);
  });
});
