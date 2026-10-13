import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import postcss from "postcss";

// ---------- o teste que faltava: o CSS COMPILA? ----------
// Este diretório tem quinze arquivos que leem o `index.css` — contraste,
// declaração morta, colunas do quadro, tamanho de alvo de toque. Todos
// leem o arquivo como TEXTO, e nenhum perguntava a coisa mais básica:
// isto ainda é CSS válido?
//
// A pergunta não é acadêmica. Uma edição deste arquivo deixou um `}`
// órfão — a chave de um `@media` cujo conteúdo tinha saído. A suíte
// inteira ficou VERDE: os testes de texto não se importam com uma chave
// a mais, e o parser de chaves do declaracao-morta.test.js atravessou o
// arquivo sem reclamar. Quem reprovou foi o `vite build`, lá no CI, com
// "[postcss] Unexpected }" — e antes disso os deploys, que rodam o mesmo
// build.
//
// O custo daquilo não foi o conserto (uma linha): foi o caminho até
// descobrir. CI vermelho, deploy vermelho, e a suíte local dizendo que
// estava tudo bem.
//
// É o mesmo postcss que o Vite usa para compilar, então o que passa aqui
// passa no build — a diferença é que aqui o retorno vem em segundos e
// aponta a linha, em vez de vir do CI dez minutos depois.
//
// Vale para TODO CSS do app, e não só para o `index.css`: o `perfil.css`
// tem 622 linhas e é o segundo maior.

// A `social.css` ficou de fora quando nasceu, e uma folha recortada à
// mão é justamente a que mais precisa: o corte é que deixa `}` órfã.
const ARQUIVOS = [
  "src/styles/index.css",
  "src/features/perfil/perfil.css",
  "src/features/social/social.css",
  "src/features/estante/estante.css",
  "src/features/stats/stats.css",
  "src/features/estante/roleta.css",
  "src/features/estante/historico.css",
  "src/features/sessao/sessao.css",
  "src/features/estante/campo-pasta.css",
];

describe("o CSS do app é CSS válido", () => {
  for (const caminho of ARQUIVOS) {
    it(`${caminho} compila sem erro de sintaxe`, () => {
      const css = readFileSync(resolve(process.cwd(), caminho), "utf8");
      // `parse` estoura CssSyntaxError com arquivo, linha e coluna — a
      // mesma mensagem que o build daria.
      expect(() => postcss.parse(css, { from: caminho })).not.toThrow();
    });

    // O par do teste acima. Uma chave a MAIS estoura no parse; uma chave
    // a MENOS, não — o postcss fecha os blocos abertos no fim do arquivo
    // e segue em frente. O resultado é pior que um erro: as regras
    // seguintes são engolidas para dentro do bloco que ficou aberto, e
    // param de valer sem nada acusar.
    it(`${caminho} abre e fecha o mesmo número de chaves`, () => {
      const css = readFileSync(resolve(process.cwd(), caminho), "utf8");
      const limpo = css.replace(/\/\*[\s\S]*?\*\//g, "");
      const abre = (limpo.match(/\{/g) || []).length;
      const fecha = (limpo.match(/\}/g) || []).length;
      expect(fecha, `${abre} chaves abertas e ${fecha} fechadas`).toBe(abre);
    });
  }
});
