import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { analisarCss } from "./analisar-css";

const css = readFileSync(resolve(process.cwd(), "src/features/perfil/perfil.css"), "utf8");
const REGRAS = analisarCss(css);
const achar = (sel, ctx = "") => REGRAS.filter((r) => r.sel === sel && r.contexto === ctx);

// ---------- a fileira do Perfil não cabia no telefone mais estreito ----------
// Medido no Chromium a 320px, com `--pad-lat: 10px` (300px úteis):
//
//   "← Estante" 108 + "Perfil" 73 + "Configurações" 145 + dois vãos 16
//   = 342px  →  transbordo de 31px
//
// E não adiantava encolher: `.perfil-tab` é `flex: 1`, mas item de flex
// não passa abaixo do próprio min-content. É a mesma armadilha do `1fr`
// sem piso na grade da estante, na versão flex — e a saída aqui não é
// dar piso, é deixar a fileira quebrar.
//
// A varredura só achou isto depois de a lista de larguras ganhar as
// BORDAS. Nas cinco confortáveis de antes, o defeito não existia.
describe("a fileira do Perfil cabe em 320px", () => {
  const CTX = "@media (max-width: 379px)";

  it("a fileira pode quebrar, e as abas quebram para a linha de baixo", () => {
    const linha = achar(".perfil-topbar-row", CTX);
    const abas = achar(".perfil-tabs", CTX);
    expect(linha.length, "sumiu a regra que deixa a fileira quebrar").toBeGreaterThan(0);
    expect(linha[0].corpo).toMatch(/flex-wrap:\s*wrap/);
    expect(abas.length, "sumiu a regra que joga as abas para a linha de baixo").toBeGreaterThan(0);
    // `100%` e não `auto`: com `auto` a quebra vira acaso do navegador.
    expect(abas[0].corpo).toMatch(/flex-basis:\s*100%/);
  });

  // ---------- e a ordem importa mais que a regra ----------
  // A primeira tentativa pôs este bloco logo abaixo do
  // `.perfil-topbar-row`, que é onde a leitura pedia — e ele nasceu
  // morto: `@media` não acrescenta especificidade, o `.perfil-tabs
  // { flex: 1 }` vinha depois, e `flex: 1` é atalho de `flex: 1 1 0%`,
  // que reescreve o `flex-basis` sem nomeá-lo. Medido: o transbordo
  // continuou exatamente 31px.
  //
  // O `regra-de-media-morta.test.js` pega essa classe inteira de defeito
  // em todas as folhas. Esta asserção é a do caso específico, com o
  // número do porquê ao lado.
  it("o bloco vem DEPOIS das regras de flex que ele corrige", () => {
    const posicao = (sel, ctx) => REGRAS.findIndex((r) => r.sel === sel && r.contexto === ctx);
    const base = posicao(".perfil-tabs", "");
    const estreito = posicao(".perfil-tabs", CTX);
    expect(base, "sumiu o `.perfil-tabs` da base").toBeGreaterThan(-1);
    expect(
      estreito,
      "a regra de 379px voltou para antes do `flex: 1` da base, e nasce morta de novo"
    ).toBeGreaterThan(base);
  });
});
