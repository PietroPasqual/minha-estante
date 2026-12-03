import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";

vi.mock("../../../services/statsService", () => ({
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  inicioSemana: (d) => d,
}));

import { useStore } from "../../../store/useStore";
import StatsModal from "../StatsModal";
import { leiturasPorSemana } from "../../../services/statsService";

const DIA = 86400000;
const em = (ms) => new Date(ms).toISOString();
const fimEm = (ano) => new Date(ano, 5, 15, 12, 0, 0).toISOString();
const BASE = Date.parse("2025-03-01T12:00:00.000Z");

const obra = (p = {}) => ({
  id: "o",
  name: "Obra",
  tipo: "manga",
  status: "finalizado",
  chapter: 100,
  tags: [],
  releituras: [],
  finalizacoes: [],
  created_at: em(BASE),
  ...p,
});

// A média mora na caixa rotulada "Nota média". Procurar pelo texto solto
// pegava também o rótulo "9" do histograma — os dois existem na tela, e a
// pergunta é sobre um deles.
const notaMedia = (container) => {
  const caixa = [...container.querySelectorAll(".stat-box")].find(
    (b) => b.querySelector(".stat-lab").textContent === "Nota média"
  );
  return caixa.querySelector(".stat-num").textContent;
};

const montar = (obras, extra = {}) => {
  useStore.setState({
    user: { id: "u1" },
    obras,
    amizades: [],
    grupos: [],
    obrasAmigos: null,
    mostrarArquivadas: false,
    ...extra,
  });
  return render(<StatsModal />);
};

afterEach(cleanup);
beforeEach(() => localStorage.clear());

describe("o painel de estatísticas", () => {
  // ---------- a média vem da biblioteca, não de uma conta local ----------
  // Estava calculada à mão dentro do modal, com um filtro próprio de "o
  // que conta como nota" — uma segunda definição ao lado da que já
  // existia. `rating: 0` é "não avaliei", e não nota zero: se entrar na
  // conta, a média de 8 e 10 vira 6.
  it("a nota média ignora o `rating: 0`, que é 'não avaliei'", () => {
    const { container } = montar([
      obra({ id: "a", rating: 8 }),
      obra({ id: "b", rating: 10 }),
      obra({ id: "c", rating: 0 }),
    ]);
    expect(notaMedia(container)).toBe("9");
  });

  it("sem nota nenhuma, a média é um traço e não um zero", () => {
    const { container } = montar([obra({ id: "a" })]);
    expect(notaMedia(container)).toBe("—");
  });

  // ---------- cada bloco cala quando não tem o que dizer ----------
  // É a regra da Parte 3 inteira: afirmar pouco com pouca certeza é pior
  // do que não afirmar. Mas calar não é sumir — cada bloco explica o que
  // falta.
  it("estante vazia explica o que falta, em vez de mostrar gráfico vazio", () => {
    montar([]);
    expect(screen.getByText(/ainda não avaliou nenhuma obra/i)).toBeTruthy();
    expect(screen.getByText(/nenhuma obra sua tem gênero/i)).toBeTruthy();
    expect(screen.getByText(/nenhuma leitura sua tem data de término/i)).toBeTruthy();
  });

  it("com poucas notas, diz quantas faltam em vez de 'dados insuficientes'", () => {
    montar([obra({ id: "a", rating: 8 }), obra({ id: "b", rating: 9 })]);
    expect(screen.getByText(/avalie mais 3/i)).toBeTruthy();
  });

  it("com notas bastante, sai a frase de verdade", () => {
    const notas = [7, 8, 9, 10, 6, 8];
    const { container } = montar(notas.map((r, i) => obra({ id: "n" + i, rating: r })));
    expect(screen.queryByText(/avalie mais/i)).toBeNull();
    // a frase forte, e não a ressalva: é ela que a Parte 3 promete
    const frase = container.querySelector(".stats-frase:not(.fraca)");
    expect(frase.textContent).toMatch(/média/i);
  });

  // Os gêneros saem das TAGS, filtradas pelo mapa de lib/generos.js —
  // "reler depois" não é gênero.
  it("conta gênero pela tag, e só o que é gênero conhecido", () => {
    montar([obra({ id: "a", tags: ["Ação", "reler depois"] }), obra({ id: "b", tags: ["ação"] })]);
    expect(screen.getByText("Ação")).toBeTruthy();
    expect(screen.queryByText("reler depois")).toBeNull();
  });

  it("nomeia as obras sem gênero em vez de escondê-las", () => {
    montar([obra({ id: "a", tags: ["Ação"] }), obra({ id: "b", tags: [] })]);
    expect(screen.getByText(/1 obra sua não tem gênero/i)).toBeTruthy();
  });

  // O ano-a-ano conta pelo FIM, e o carimbo é `finalizacoes`.
  it("o ano a ano aparece quando há data de término", () => {
    montar([
      obra({ id: "a", finalizacoes: [fimEm(2024)] }),
      obra({ id: "b", finalizacoes: [fimEm(2025)] }),
    ]);
    expect(screen.queryByText(/nenhuma leitura sua tem data de término/i)).toBeNull();
    expect(screen.getByText("'24")).toBeTruthy();
    expect(screen.getByText("'25")).toBeTruthy();
  });

  // Leitura terminada antes do finalizacoes.sql não tem carimbo e sumiria
  // do gráfico sem deixar rastro.
  it("avisa das leituras sem data de término", () => {
    montar([
      obra({ id: "a", finalizacoes: [fimEm(2024)] }),
      obra({ id: "b", finalizacoes: [fimEm(2025)] }),
      obra({ id: "c", finalizacoes: [] }),
    ]);
    expect(screen.getByText(/1 sem data de término/i)).toBeTruthy();
  });

  it("a maratona aparece com a unidade do tipo da obra", () => {
    montar([
      obra({ id: "a", name: "Num dia", chapter: 40, finalizacoes: [em(BASE + 3600000)] }),
      obra({ id: "b", name: "Devagar", chapter: 100, finalizacoes: [em(BASE + 50 * DIA)] }),
      obra({ id: "c", name: "Média", chapter: 90, finalizacoes: [em(BASE + 9 * DIA)] }),
    ]);
    expect(screen.getByText(/40 cap\. no mesmo dia/i)).toBeTruthy();
  });
});

// ---------- a Coruja vem do histórico da conta ----------
// Sem a marca `achv:coruja` do aparelho (o "Sair" apaga), a tela ainda
// sabe que houve leitura de madrugada: as leituras da loja são da conta.
describe("a Coruja no painel", () => {
  const cartao = (container, nome) =>
    [...container.querySelectorAll(".achv")].find(
      (e) => e.querySelector(".nm").textContent === nome
    );

  it("aberta pela leitura das 1h40 do histórico, sem marca no aparelho", () => {
    const madrugada = new Date(2026, 8, 24, 1, 40).toISOString();
    const { container } = montar([obra()], {
      leituras: [{ obra_id: "o", delta: 1, created_at: madrugada }],
    });
    expect(localStorage.getItem("achv:coruja")).toBeNull();
    expect(cartao(container, "Coruja").className).not.toMatch(/locked/);
  });

  it("trancada quando o histórico não tem leitura de madrugada", () => {
    const tarde = new Date(2026, 8, 24, 15, 0).toISOString();
    const { container } = montar([obra()], {
      leituras: [{ obra_id: "o", delta: 1, created_at: tarde }],
    });
    expect(cartao(container, "Coruja").className).toMatch(/locked/);
  });
});

// ---------- oito semanas em branco viram uma frase ----------
// Sem avanço nenhum, o gráfico semanal era a linha de base e oito datas
// embaixo de um vão branco, sem dizer se faltava dado ou havia defeito.
// Os vizinhos (notas, ano a ano) já trocavam o vazio por uma frase.
describe("o progresso por semana", () => {
  const SEMANAS = Array.from({ length: 8 }, (_, i) => BASE + i * 7 * DIA);
  const vazio = /Nenhum avanço nas últimas oito semanas/;

  it("sem avanço nenhum, diz isso em vez de desenhar o vazio", async () => {
    leiturasPorSemana.mockResolvedValueOnce({ inicios: SEMANAS, valores: Array(8).fill(0) });
    const { container } = montar([obra()]);
    const frase = await screen.findByText(vazio);
    expect(frase.className).toBe("stats-vazio");
    // nenhuma das oito datas sobra embaixo de um gráfico que não existe
    const rotulos = [...container.querySelectorAll(".bar-label")].map((r) => r.textContent);
    expect(rotulos.some((r) => /^\d{2}\/\d{2}$/.test(r))).toBe(false);
  });

  it("com avanço em alguma semana, o gráfico volta com as oito", async () => {
    const valores = [0, 0, 3, 0, 0, 12, 0, 5];
    leiturasPorSemana.mockResolvedValueOnce({ inicios: SEMANAS, valores });
    const { container } = montar([obra()]);
    await screen.findByText("12");
    expect(screen.queryByText(vazio)).toBeNull();
    const rotulos = [...container.querySelectorAll(".bar-label")].map((r) => r.textContent);
    expect(rotulos.filter((r) => /^\d{2}\/\d{2}$/.test(r))).toHaveLength(8);
  });
});
