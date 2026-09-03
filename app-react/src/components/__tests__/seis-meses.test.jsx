import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { useStore } from "../../store/useStore";
import { SeisMeses } from "../StreakBar";

// ---------- este arquivo quebrava sozinho todo dia 1º ----------
// O relógio era o de verdade, e a base de teste é "1, 40 e 41 dias
// atrás". No dia 1 de qualquer mês, a leitura de "1 dia atrás" cai no mês
// PASSADO — e aí o mês corrente fica sem leitura nenhuma.
//
// O componente, por desenho, não desenha barra em mês vazio (é a regra
// que o teste logo abaixo cobra: "mês sem leitura não mostra número nem
// barra"). Sem barra não há `.bar.now`, e o teste do destaque falhava —
// no app não havia defeito nenhum, era o calendário virando.
//
// Uma data fixa no meio do mês resolve, e não esconde nada: o que o teste
// quer dizer é "a leitura de ontem cai no mês corrente e ele é o
// destacado", e isso continua sendo exatamente o que ele verifica.
const QUANDO = new Date("2026-03-15T12:00:00Z");
const diasAtras = (n) => {
  const d = new Date(QUANDO);
  d.setDate(d.getDate() - n);
  return d.toISOString();
};

const montar = (leituras) => useStore.setState({ leituras });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(QUANDO);
  localStorage.clear();
  montar([
    { delta: 12, created_at: diasAtras(1) },
    { delta: 30, created_at: diasAtras(40) },
    { delta: 4, created_at: diasAtras(41) },
  ]);
});

afterEach(() => vi.useRealTimers());

describe("as duas vistas dos últimos 6 meses", () => {
  it("abre no mapa de calor", () => {
    const { container } = render(<SeisMeses />);
    expect(container.querySelector(".heatmap")).toBeTruthy();
    expect(container.querySelector(".chart")).toBeNull();
    expect(screen.getByRole("button", { name: "Mapa" }).getAttribute("aria-pressed")).toBe("true");
  });

  // Alternam em vez de empilhar: a mesma base respondendo a perguntas
  // diferentes, e dois gráficos num cartão de 360px não cabem legíveis.
  it("trocar para colunas substitui o mapa, não soma outro gráfico", () => {
    const { container } = render(<SeisMeses />);
    fireEvent.click(screen.getByRole("button", { name: "Colunas" }));

    expect(container.querySelector(".chart")).toBeTruthy();
    expect(container.querySelector(".heatmap")).toBeNull();
    expect(container.querySelectorAll(".bar-col")).toHaveLength(6);
    expect(screen.getByRole("button", { name: "Colunas" }).getAttribute("aria-pressed")).toBe(
      "true"
    );
  });

  // O mês corrente ganha destaque — é o que a pessoa ainda pode mudar.
  it("só o mês de hoje vem marcado", () => {
    const { container } = render(<SeisMeses />);
    fireEvent.click(screen.getByRole("button", { name: "Colunas" }));
    expect(container.querySelectorAll(".bar.now")).toHaveLength(1);
    // e é a última coluna, porque o gráfico vai do mais antigo ao mais novo
    const barras = [...container.querySelectorAll(".bar")];
    expect(barras[barras.length - 1].classList.contains("now")).toBe(true);
  });

  // Um "0" pendurado em cada mês vazio é ruído: a coluna ausente já diz.
  it("mês sem leitura não mostra número nem barra", () => {
    montar([{ delta: 7, created_at: diasAtras(1) }]);
    const { container } = render(<SeisMeses />);
    fireEvent.click(screen.getByRole("button", { name: "Colunas" }));

    const vals = [...container.querySelectorAll(".bar-val")].map((e) => e.textContent);
    expect(vals.filter((v) => v !== "")).toEqual(["7"]);
    // e nem barra: `height: 0` deixava a borda de 2px como um risco no
    // chão, que de longe parece leitura minúscula em vez de nenhuma
    expect(container.querySelectorAll(".bar")).toHaveLength(1);
  });

  // Sem piso, 1 capítulo contra 900 vira altura 0 — a coluna some e o
  // gráfico diz "não li" num mês em que a pessoa leu.
  it("mês de leitura pouca não some contra um mês enorme", () => {
    montar([
      { delta: 900, created_at: diasAtras(1) },
      { delta: 1, created_at: diasAtras(40) },
    ]);
    const { container } = render(<SeisMeses />);
    fireEvent.click(screen.getByRole("button", { name: "Colunas" }));

    const visiveis = [...container.querySelectorAll(".bar")]
      .map((e) => parseFloat(e.style.height))
      .filter((h) => h > 0);
    expect(visiveis).toHaveLength(2);
    expect(Math.min(...visiveis)).toBeGreaterThanOrEqual(2);
  });

  // A preferência é da PESSOA, não da tela: quem gosta de colunas as
  // quer no perfil e nas estatísticas, sem clicar de novo em cada um.
  it("a escolha sobrevive a fechar e reabrir", () => {
    const primeira = render(<SeisMeses />);
    fireEvent.click(screen.getByRole("button", { name: "Colunas" }));
    primeira.unmount();

    const { container } = render(<SeisMeses />);
    expect(container.querySelector(".chart")).toBeTruthy();
    expect(container.querySelector(".heatmap")).toBeNull();
  });

  it("sem nenhuma leitura, não mostra gráfico nenhum", () => {
    montar([]);
    const { container } = render(<SeisMeses />);
    expect(container.firstChild).toBeNull();
  });
});
