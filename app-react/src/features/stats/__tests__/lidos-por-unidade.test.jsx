import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("../../../services/statsService", () => ({
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  inicioSemana: (d) => d,
}));

import { useStore } from "../../../store/useStore";
import StatsModal from "../StatsModal";

const obra = (p = {}) => ({
  id: String(Math.random()),
  name: "Obra",
  tipo: "manga",
  status: "lendo",
  chapter: 10,
  tags: [],
  releituras: [],
  finalizacoes: [],
  ...p,
});

const montar = (obras) => {
  useStore.setState({
    user: { id: "u1" },
    obras,
    amizades: [],
    grupos: [],
    obrasAmigos: null,
    mostrarArquivadas: false,
  });
  return render(<StatsModal />);
};

const quadro = (container, rotulo) =>
  [...container.querySelectorAll(".stat-box")].find(
    (b) => b.querySelector(".stat-lab").textContent === rotulo
  );

afterEach(cleanup);
beforeEach(() => localStorage.clear());

// ---------- "Cap. lidos" somava capítulo, episódio, página e MINUTO ----------
// O `stats.totalCaps` é `obras.reduce((s, o) => s + o.chapter)`, sem
// olhar o tipo. O `functions/previa.js` recusa exatamente essa soma no
// cartão do link, e escreve o motivo: "um número que mente não fica
// melhor por estar num cartão bonito". O quadro fazia o que a prévia
// recusou.
//
// Aqui o tipo está na mão — a soma é sobre `obras`, e cada uma tem
// `.tipo` na mesma linha —, então dá para fazer o certo sem migração:
// `somaPorUnidade` já existe e já é o que a pasta, o ranking e a estante
// pública usam.
describe("o quadro dos lidos", () => {
  it("com uma unidade só, sai como sempre saiu", () => {
    const { container } = montar([obra({ chapter: 210 })]);
    expect(quadro(container, "Lidos").querySelector(".stat-num").textContent).toBe("210 cap.");
  });

  it("separa por unidade quando a estante é mista", () => {
    const { container } = montar([
      obra({ chapter: 210, tipo: "manga" }),
      obra({ chapter: 130, tipo: "anime" }),
    ]);
    expect(quadro(container, "Lidos").querySelector(".stat-num").textContent).toBe(
      "210 cap. · 130 ep."
    );
  });

  // ---------- o pior caso não é o episódio, é o MINUTO ----------
  // `TIPOS.filme` conta em minuto. Somado cru, um filme de duas horas
  // entrava neste quadro valendo 120 — mais que a maioria dos mangás
  // inteiros de uma estante. Este teste é o que impede a soma de voltar:
  // 12 + 120 dá 132, e 132 é o número que não pode aparecer.
  it("um filme não vira 120 capítulos", () => {
    const { container } = montar([
      obra({ chapter: 12, tipo: "manga" }),
      obra({ chapter: 120, tipo: "filme" }),
    ]);
    const texto = quadro(container, "Lidos").querySelector(".stat-num").textContent;
    expect(texto).toBe("12 cap. · 120 min");
    expect(texto).not.toContain("132");
  });

  // A ordem vem de `TIPOS`, e não da estante: sem isso "cap. · ep."
  // viraria "ep. · cap." só porque a pessoa adicionou uma obra nova, e o
  // quadro mudaria de forma sem nada ter mudado.
  it("a ordem não depende da ordem da estante", () => {
    const { container } = montar([
      obra({ chapter: 130, tipo: "anime" }),
      obra({ chapter: 210, tipo: "manga" }),
    ]);
    expect(quadro(container, "Lidos").querySelector(".stat-num").textContent).toBe(
      "210 cap. · 130 ep."
    );
  });

  // Estante nova não mostra "0 cap.", que afirmaria uma unidade que
  // ninguém escolheu ainda. O `totalLido` devolve string vazia, e o
  // quadro cai no zero.
  it("estante sem progresso mostra zero, e não uma unidade inventada", () => {
    const { container } = montar([obra({ chapter: 0 })]);
    expect(quadro(container, "Lidos").querySelector(".stat-num").textContent).toBe("0");
  });

  // ---------- e o gráfico continua sendo um rótulo, não uma conta ----------
  // A tabela `leituras` é `{obra_id, delta, created_at}`, sem tipo.
  // Separar por unidade ali seria inventar um dado que não existe — o
  // que dá é o título parar de dizer "capítulos".
  it("o gráfico por semana não afirma capítulo", () => {
    const { container } = montar([obra()]);
    const titulos = [...container.querySelectorAll(".chart-title")].map((t) => t.textContent);
    expect(titulos.some((t) => /cap[íi]tulo/i.test(t))).toBe(false);
  });
});
