import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { escreverRota, lerRota } from "./rota";

const manifest = JSON.parse(readFileSync(resolve(process.cwd(), "public/manifest.json"), "utf8"));

// ---------- o Estanty instalado no computador ----------
// Pelo Chrome ou pelo Edge, o PWA vira o "launcher" do PC: janela
// própria, ícone no Menu Iniciar e na barra de tarefas. Duas coisas do
// manifest só aparecem lá, e nada mais no app quebra se elas sumirem.

describe("a identidade do app instalado", () => {
  // Sem `id`, o navegador usa o `start_url` como identidade. Fixar o
  // MESMO valor ("/") não muda nada para quem já instalou — e impede que
  // um `start_url` novo um dia transforme o app instalado em outro app,
  // com outro ícone, ao lado do antigo.
  it("o `id` é fixo e igual ao `start_url` de sempre", () => {
    expect(manifest.id).toBe("/");
    expect(manifest.start_url).toBe("/");
  });
});

// ---------- os atalhos do botão direito no ícone ----------
// Cada atalho é um endereço que o app abre FRIO — a janela nasce nele.
// Um endereço que o `lerRota` saneia (seção que não existe, modal que
// não volta de URL fria) cairia na estante sem explicação, com cara de
// atalho quebrado.
describe("os atalhos do ícone levam aonde dizem", () => {
  const atalhos = manifest.shortcuts || [];

  it("existe pelo menos um atalho", () => {
    expect(atalhos.length).toBeGreaterThan(0);
  });

  for (const atalho of atalhos) {
    it(`“${atalho.name}” é um endereço que a rota entende inteiro`, () => {
      expect(atalho.url.startsWith("/?")).toBe(true);
      const search = atalho.url.slice(1);
      expect(escreverRota(lerRota(search))).toBe(search);
    });
  }

  // Só as camadas com `abrir` na tabela do `useRota.js` voltam de uma
  // URL fria. `form` (Nova obra) não volta, e um atalho para ele abriria
  // a estante sem formulário nenhum.
  it("nenhum atalho aponta para uma camada que não abre de URL fria", () => {
    const abremFrias = ["stats", "roleta", "guia", "retrospectiva"];
    for (const { url } of atalhos) {
      const { modal } = lerRota(url.slice(1));
      if (modal) expect(abremFrias).toContain(modal);
    }
  });
});
