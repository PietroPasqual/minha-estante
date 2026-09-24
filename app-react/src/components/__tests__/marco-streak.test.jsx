import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, act } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

vi.mock("../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasRecentes: vi.fn(async () => []),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));

import { useStore } from "../../store/useStore";
import Masthead from "../Masthead";
import { diaLocal, somarDias } from "../../lib/datas";
import { NIVEL_MAXIMO } from "../../lib/marcos";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");

// ---------- a comemoração é no momento da mudança ----------
// Escolha do usuário: anima quando o marco é CRUZADO, não toda vez que o
// app abre estando acima dele. A escada é 10 / 25 / 50 / 100 / 200 /
// 400 / 800 / 1600 (lib/marcos.js), e a variação visual é de intensidade
// do próprio vermelho — os cinco acentos do app já carregam significado.

const obra = { id: "o1", name: "Obra", chapter: 1, status: "lendo", tipo: "manga", tags: [] };

// leituras em N dias seguidos, terminando ONTEM
const diasAnteriores = (n) =>
  Array.from({ length: n }, (_, i) => ({
    obra_id: "o1",
    delta: 1,
    created_at: new Date(somarDias(diaLocal(), -(i + 1)) + "T12:00:00").toISOString(),
  }));

const montar = (leituras) => {
  localStorage.clear();
  useStore.setState({
    obras: [obra],
    user: { id: "u1", user_metadata: {} },
    perfil: null,
    leituras,
    streak: { atual: leituras.length, hojeLido: false },
    melhor: leituras.length,
    marcoNovo: null,
    meta: { alvo: 30, lidos: 0, semana: "2026-01-05" },
    novidades: {},
  });
};

const ler = () => {
  act(() => {
    useStore.getState().mudarCap("o1", 1);
    vi.advanceTimersByTime(500);
  });
};

const chip = () => document.querySelector(".streak-chip-mini");

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("a chama esquenta conforme a escada", () => {
  it("antes do primeiro degrau não há nível pintado", () => {
    montar(diasAnteriores(5));
    render(<Masthead />);
    expect(chip().dataset.nivel).toBe("0");
  });

  it("aos 10 dias entra o primeiro nível", () => {
    montar(diasAnteriores(9));
    render(<Masthead />);
    ler();
    expect(chip().dataset.nivel).toBe("1");
  });

  it("aos 100 dias, o quarto", () => {
    montar(diasAnteriores(100));
    render(<Masthead />);
    expect(chip().dataset.nivel).toBe("4");
  });

  // Sem teto, uma sequência longa geraria um `data-nivel` sem regra
  // correspondente — e a chama voltaria ao normal justamente em quem
  // mais leu.
  it("uma sequência enorme para no último nível desenhado", () => {
    montar([]);
    useStore.setState({ streak: { atual: 99999, hojeLido: true } });
    render(<Masthead />);
    const nivel = chip().dataset.nivel;
    expect(css, `não existe regra para o nível ${nivel}`).toContain(`[data-nivel="${nivel}"]`);
  });
});

describe("comemorar só ao cruzar", () => {
  it("cruzar os 10 dias acende a comemoração", () => {
    montar(diasAnteriores(9));
    render(<Masthead />);
    expect(chip().className).not.toContain("comemora");
    ler();
    expect(chip().className).toContain("comemora");
  });

  it("ler sem cruzar degrau não comemora", () => {
    montar(diasAnteriores(11));
    render(<Masthead />);
    ler();
    expect(chip().className).not.toContain("comemora");
  });

  // ---------- a festa acaba ----------
  // Quem apaga é um timer, e não o `animationend`: aquele evento não
  // dispara para quem pediu menos movimento no sistema (a animação nem
  // começa), e o selo ficaria marcado como "comemorando" para sempre.
  it("a comemoração termina sozinha", () => {
    montar(diasAnteriores(9));
    render(<Masthead />);
    ler();
    expect(chip().className).toContain("comemora");
    act(() => vi.advanceTimersByTime(1500));
    expect(chip().className).not.toContain("comemora");
    expect(useStore.getState().marcoNovo).toBe(null);
  });

  // Sem a chave guardada, o `antes` viria do banco com a sequência já
  // completa e o cruzamento pareceria novo a cada abertura.
  it("reabrir o app não recomeça a festa", () => {
    montar(diasAnteriores(9));
    render(<Masthead />);
    ler(); // cruzou os 10 e comemorou
    act(() => vi.advanceTimersByTime(1500));

    // simula a abertura seguinte: mesma sequência, marco já guardado
    cleanup();
    useStore.setState({
      leituras: diasAnteriores(9),
      streak: { atual: 9, hojeLido: false },
      marcoNovo: null,
    });
    render(<Masthead />);
    ler();
    expect(chip().className).not.toContain("comemora");
  });
});

describe("o desenho da comemoração", () => {
  // Festa, não estado: uma animação infinita no cabeçalho vira
  // distração permanente.
  it("toca uma vez, não em laço", () => {
    const i = css.indexOf(".streak-chip-mini.comemora {");
    expect(i, "a regra da comemoração sumiu").toBeGreaterThan(-1);
    const corpo = css.slice(i, css.indexOf("}", i));
    expect(corpo).toContain("animation:");
    expect(corpo, "a comemoração virou laço infinito").not.toContain("infinite");
  });

  // Quem pediu menos movimento no sistema não recebe nem o pulo nem o
  // brilho — e a regra global é o que garante isso para as duas.
  it("quem pediu menos movimento não recebe animação", () => {
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)[^}]*\*[^}]*animation:\s*none\s*!important/
    );
  });
});

// ---------- cada degrau precisa PARECER diferente do anterior ----------
// A primeira versão do CSS começava no nível 2, e medindo os oito
// degraus no Chromium os níveis 0 e 1 saíam idênticos:
// `rgba(226,59,46,0.2)` nos dois. Ou seja, o PRIMEIRO marco — o que mais
// importa para quem está começando — não mudava nada na tela.
//
// Nenhum teste pegou: eles conferiam o `data-nivel`, que estava certo. O
// que faltava era perguntar se o desenho muda.
//
// Cada degrau é UM bloco `[data-nivel="N"] { … }` com todos os
// ingredientes dele (cor, lavagem, faíscas, brasa, halo). A aparência é
// o conteúdo do bloco; o nível 0 não tem bloco e fica com os padrões.
const aparencia = (n) => {
  const bloco = css.match(new RegExp(`\\[data-nivel="${n}"\\]\\s*\\{([^}]*)\\}`));
  return bloco ? bloco[1].replace(/\s+/g, " ").trim() : "base";
};

describe("nenhum degrau é igual ao anterior", () => {
  it("os oito degraus têm oito aparências", () => {
    const vistas = [];
    for (let n = 0; n <= NIVEL_MAXIMO; n++) vistas.push(aparencia(n));
    // o nível 0 é a chama de sempre, e é isso que ele deve ser
    expect(vistas[0]).toBe("base");
    expect(new Set(vistas).size, `degraus repetidos: ${vistas.join("  /  ")}`).toBe(
      NIVEL_MAXIMO + 1
    );
  });

  // O caso exato que escapou: o primeiro marco tem de sair do zero.
  it("o primeiro marco muda a chama", () => {
    expect(aparencia(1)).not.toBe(aparencia(0));
  });
});

// ---------- a chama é da SEQUÊNCIA, não da paleta do perfil ----------
// Ela usava `--acento`, que é a cor escolhida pela pessoa: quem
// escolhia roxo ganhava chama roxa na barra e laranja no cabeçalho. A
// chama agora lê só `--chama` (definida pelo degrau) com `--red` de
// reserva — e `--red` é a única cor que a paleta do perfil não reescreve.
describe("a cor da chama não depende da cor escolhida", () => {
  it("nenhuma regra de chama acesa usa o acento do perfil", () => {
    const regras = [...css.matchAll(/([^{}]*\.aceso[^{}]*)\{([^}]*)\}/g)].filter(([, sel]) =>
      /chama/.test(sel)
    );
    expect(regras.length).toBeGreaterThan(0);
    for (const [, sel, corpo] of regras)
      expect(corpo, `${sel.trim()} ainda usa --acento`).not.toMatch(/--acento/);
  });

  it("todo degrau define a própria cor", () => {
    for (let n = 1; n <= NIVEL_MAXIMO; n++)
      expect(aparencia(n)).toContain(`--chama: var(--marco-${n})`);
  });
});
