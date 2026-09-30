import { describe, it, expect, beforeEach } from "vitest";
import { render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { useStore } from "../../store/useStore";
import { StreakBar } from "../StreakBar";
import { IconChama } from "../Icons";

// caminho a partir da raiz do projeto: em jsdom o import.meta.url do
// vitest não é endereço de arquivo (mesmo motivo de status-css.test.js)
const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");

beforeEach(() => useStore.setState({ streak: { atual: 5, hojeLido: true }, melhor: 9 }));

// ---------- A chama deixou de ser emoji ----------
// O 🔥 era desenhado pelo SISTEMA: um traço no Android, outro no PC,
// outro no iPhone. E "não li hoje" só existia como `filter: grayscale`,
// que dava ao selo cara de imagem quebrada.
describe("a chama é desenho nosso, não emoji do sistema", () => {
  it("a barra desenha um svg e não um caractere de emoji", () => {
    const { container } = render(<StreakBar />);
    const chama = container.querySelector(".streak-chama");
    expect(chama.querySelector("svg")).toBeTruthy();
    expect(chama.textContent).toBe("");
  });

  // Decorativa: o número e o texto ao lado já dizem "5 dias seguidos".
  it("não é lida em voz alta duas vezes", () => {
    const { container } = render(<StreakBar />);
    expect(container.querySelector(".streak-chama").getAttribute("aria-hidden")).toBe("true");
  });

  // O ponto de ter DUAS peças: aceso e apagado se distinguem pela forma,
  // não só pela cor — o que continua funcionando para quem não separa
  // bem laranja de cinza.
  it("o desenho traz corpo e núcleo, e o CSS esconde o núcleo apagado", () => {
    const { container } = render(<IconChama />);
    expect(container.querySelector(".chama-corpo")).toBeTruthy();
    expect(container.querySelector(".chama-nucleo")).toBeTruthy();
    expect(css).toMatch(/\.chama-nucleo\s*\{\s*display:\s*none/);
    expect(css).toContain(".streak-chama.aceso .chama-nucleo");
  });
});

// ---------- O acento, não verde ----------
// Verde neste app quer dizer STATUS ("Lendo", "Finalizado"). No mapa de
// calor ele não significava status nenhum — era só a cor que todo mundo
// copia do GitHub, e destoava do acento do resto do site.
//
// O token passou de `--red` para `--acento` quando a cor do perfil virou
// o acento do app: o mapa de calor é identidade, não status, então ele
// acompanha a cor escolhida. O que o teste guarda é o mesmo — que a
// escala inteira sai de UM token e que esse token não é o verde.
describe("o mapa de calor usa o acento do site", () => {
  it("nenhum nível do mapa é verde", () => {
    for (const n of [1, 2, 3, 4]) {
      const regra = css.split("\n").find((l) => l.includes(`.hm-dia.n${n} {`));
      expect(regra, `sem regra para o nível ${n}`).toBeTruthy();
      expect(regra, `o nível ${n} ainda é verde`).not.toMatch(/--green|46,\s*158,\s*99/);
      expect(regra, `o nível ${n} não usa o acento`).toMatch(/--acento/);
    }
  });

  // O defeito antigo: os níveis 1–3 eram `rgba(46, 158, 99, …)` escrito
  // na mão, então no tema escuro eles continuavam no verde claro
  // enquanto o nível 4 (`var(--green)`) trocava. A escala inteira agora
  // sai do mesmo token e clareia junto.
  it("--red-rgb existe nos três blocos de tema", () => {
    expect(css.match(/--red-rgb:/g) || []).toHaveLength(3);
  });
});
