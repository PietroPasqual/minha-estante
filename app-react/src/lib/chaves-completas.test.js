import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, join, sep } from "node:path";
import { traduzir } from "./i18n";

// ---------- toda chave traduzida precisa existir em EN ----------
// O `traduzir()` devolve o PRÓPRIO texto quando não acha a chave. Isso é
// de propósito e está escrito no topo do i18n.js: a tela nunca quebra
// por faltar tradução, só continua em português até alguém preencher.
//
// O preço é que a falta é SILENCIOSA. Nada avisa, nenhum teste cai, e a
// tela em inglês mostra uma frase em português sem que ninguém perceba —
// foi assim que as duas faces do antigo botão de recolher o rail ficaram
// de fora desde que ele nasceu, justamente nos dois atributos que o
// leitor de tela anuncia (`aria-label` e `title`).
//
// Este teste é o aviso que não existia. Ele varre o código atrás de todo
// `t("…")` e `traduzir(idioma, "…")` e confere um por um. Quem acrescentar
// o texto traduzido de amanhã e esquecer o dicionário descobre aqui, e
// não em produção.

const RAIZ = resolve(process.cwd(), "src");

function arquivos(dir) {
  const saida = [];
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) {
      // os testes ficam de fora: eles montam chaves de mentira de
      // propósito, e cobrá-las seria pedir tradução para fixture
      if (nome === "__tests__") continue;
      saida.push(...arquivos(caminho));
      continue;
    }
    if (!/\.(js|jsx)$/.test(nome) || /\.test\.(js|jsx)$/.test(nome)) continue;
    saida.push(caminho);
  }
  return saida;
}

// `t("…")` é o apelido que os componentes dão ao `traduzir` com o idioma
// já preso; a forma longa aparece em quem chama uma vez só. As duas
// contam.
const CHAMADAS = /\bt\("([^"]+)"\)|\btraduzir\([A-Za-z_$][\w$]*, *"([^"]+)"\)/g;

function chavesUsadas() {
  const achadas = new Map(); // chave -> arquivos onde aparece
  for (const caminho of arquivos(RAIZ)) {
    // o próprio i18n.js fica de fora: o "O texto em português" do
    // comentário de "como estender" é exemplo, não texto de tela
    if (caminho.endsWith(`lib${sep}i18n.js`)) continue;
    const src = readFileSync(caminho, "utf8");
    for (const m of src.matchAll(CHAMADAS)) {
      const chave = m[1] || m[2];
      if (!achadas.has(chave)) achadas.set(chave, []);
      achadas.get(chave).push(caminho.replace(RAIZ, "src"));
    }
  }
  return achadas;
}

describe("o dicionário cobre tudo que o app manda traduzir", () => {
  it("a varredura acha as chamadas (senão o teste passaria vazio)", () => {
    const usadas = chavesUsadas();
    expect(usadas.size, "nenhum `t(…)` encontrado: a regex ou o caminho mudou").toBeGreaterThan(5);
    // uma âncora conhecida, para o teste não passar achando outra coisa
    expect([...usadas.keys()]).toContain("Navegação principal");
  });

  it("nenhuma chave usada fica sem tradução em inglês", () => {
    const faltando = [];
    for (const [chave, onde] of chavesUsadas()) {
      // `traduzir` devolvendo o próprio texto é exatamente o sintoma:
      // significa que a chave não está no EN. Comparar com o objeto
      // direto exigiria exportá-lo só para o teste.
      if (traduzir("en", chave) === chave) faltando.push(`${chave}  (${onde.join(", ")})`);
    }
    expect(faltando, "estas aparecem em inglês como estão escritas em português").toEqual([]);
  });

  // A regra do arquivo: a chave É o texto em português, e não algo tipo
  // `nav.perfil`. Uma chave abstrata quebraria a promessa de que quem lê
  // o componente já vê o que aparece na tela.
  it("as chaves continuam sendo o texto em português", () => {
    for (const chave of chavesUsadas().keys()) {
      expect(chave, "chave abstrata: o dicionário é indexado pelo texto").not.toMatch(
        /^[a-z]+\.[a-z]/
      );
    }
  });
});

// ---------- as duas que motivaram tudo isto não existem mais ----------
// Elas eram do botão que recolhia o rail, removido a pedido do dono
// ("somente deixar normal"). As chaves saíram do dicionário junto com
// ele, e este par de casos saiu junto com as chaves: um teste que
// afirmasse a tradução de um texto que ninguém mais mostra guardaria o
// dicionário contra a limpeza dele.
//
// A varredura acima é o que ficou, e é a parte que valia: ela vale para
// TODA chave, não para estas duas.
