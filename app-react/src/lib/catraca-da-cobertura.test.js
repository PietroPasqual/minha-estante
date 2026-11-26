// @vitest-environment node
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import config, { CALIBRADO_PARA_VITEST } from "../../vite.config.js";

// ---------- quem guarda a catraca ----------
// A cobertura só serve para uma coisa: avisar quando ela CAIR. Isso
// depende de dois arquivos que ninguém abre no dia a dia — o piso no
// `vite.config.js` e o passo no `ci.yml` —, e os dois são fáceis de
// afrouxar sem querer no meio de outra mudança: baixar um número para
// "destravar o CI" é uma linha, e apagar o `--coverage` do comando é
// nenhuma.
//
// Este teste é a linha visível no diff. Ele não mede cobertura: mede se
// a medição continua ligada.

const raiz = resolve(import.meta.dirname, "../..");
const ler = (caminho) => readFileSync(resolve(raiz, caminho), "utf8");

// O `vite.config.js` virou uma FUNÇÃO de `({ mode })` quando os testes
// precisaram alcançar `supabase/functions`, que fica fora da raiz do
// Vite — a liberação do `fs.allow` vale só no modo `test`. Aqui o modo
// não muda nada do que se mede, mas o config precisa ser resolvido.
const resolvido =
  typeof config === "function" ? config({ mode: "test", command: "serve" }) : config;

const pisos = resolvido.test.coverage.thresholds;

// ---------- o número do piso não significa nada sem a régua ----------
// Na subida do vitest 2 para o 4, o provider v8 trocou "faixas de
// execução mapeadas por sourcemap" por contagem por AST. O denominador
// de linhas caiu de 24.290 para 7.031 no MESMO código, e a porcentagem
// desabou enquanto as linhas descobertas encolhiam de 1.724 para 873.
//
// Os pisos de 90/90/80/88 continuaram parecendo válidos, e não eram:
// mediam outra coisa. O único aviso foi o CI vermelho — e a reação mais
// provável a um CI vermelho é baixar o número, que é exatamente o que
// não se pode fazer.
//
// Este teste transforma esse acidente numa trava: os pisos ficam
// amarrados à major do vitest sob a qual foram medidos. Trocar de vitest
// sem refazer a medição derruba a suíte, com a instrução do que fazer.
describe("os pisos valem para a régua com que foram medidos", () => {
  const pkg = JSON.parse(ler("package.json"));
  const declarada = pkg.devDependencies.vitest;
  const majorInstalada = Number(declarada.replace(/^[^0-9]*/, "").split(".")[0]);

  it("a marca de calibração acompanha a major do vitest instalada", () => {
    expect(
      CALIBRADO_PARA_VITEST,
      `o vitest está em ${declarada}, mas os pisos de cobertura foram ` +
        `medidos sob o vitest ${CALIBRADO_PARA_VITEST}. Refaça a medição ` +
        `(npm run test:coverage), ajuste os pisos para o valor medido ` +
        `arredondado para baixo, e atualize CALIBRADO_PARA_VITEST no ` +
        `vite.config.js — não baixe número para destravar o CI`
    ).toBe(majorInstalada);
  });
});

describe("os pisos de cobertura", () => {
  // Os valores são a medição de 16/08/2026 arredondada para baixo. O
  // teste não repete os números um a um de propósito: fazer isso
  // obrigaria a mexer aqui a cada vez que a cobertura SOBE, e a catraca
  // ficaria mais cara de apertar do que de afrouxar.
  it("existem para as quatro medidas", () => {
    expect(Object.keys(pisos).sort()).toEqual(["branches", "functions", "lines", "statements"]);
  });

  it("nenhum deles é fraco a ponto de não travar nada", () => {
    for (const [medida, piso] of Object.entries(pisos))
      expect(piso, medida).toBeGreaterThanOrEqual(80);
  });

  // Um piso acima do medido deixaria o CI vermelho no dia em que foi
  // escrito — e a primeira reação a uma trava que grita sempre é
  // desligá-la.
  it("nenhum deles é aspiração: 100 travaria hoje", () => {
    for (const [medida, piso] of Object.entries(pisos)) expect(piso, medida).toBeLessThan(100);
  });
});

describe("o que a medição alcança", () => {
  it("olha o app inteiro, e não só o que algum teste importou", () => {
    expect(resolvido.test.coverage.include).toContain("src/**/*.{js,jsx}");
  });

  // Contar os testes mediria o quanto o teste executa a si mesmo — perto
  // de 100% sempre, e sem significado nenhum.
  it("não conta os próprios testes", () => {
    const fora = resolvido.test.coverage.exclude;
    expect(fora).toContain("src/**/*.test.{js,jsx}");
    expect(fora).toContain("src/**/__tests__/**");
  });
});

describe("o relatório não entra no repositório", () => {
  it("`coverage/` está no .gitignore", () => {
    expect(ler("../.gitignore")).toMatch(/^\*\*\/coverage\/$/m);
  });
});

describe("o CI roda a suíte com a cobertura ligada", () => {
  const ci = ler("../.github/workflows/ci.yml");

  it("chama o script que mede", () => {
    expect(ci).toContain("npm run test:coverage");
  });

  // Dois passos rodando a suíte inteira seria dobrar o tempo do CI para
  // ter a mesma resposta duas vezes.
  it("e não roda a suíte duas vezes", () => {
    expect(ci).not.toMatch(/run: npm test\s*$/m);
  });

  // ---------- as fatias zeram o piso; a junção, não ----------
  // A suíte roda em três fatias e cada uma sozinha cobre ~55% do código,
  // então nelas os pisos vão a zero pela linha de comando. O que mantém
  // a catraca de pé é a junção (`--merge-reports`) cobrar os pisos do
  // `vite.config.js` sobre o total. Se o zero vazar para a junção — um
  // copiar e colar basta —, a catraca some sem nenhum teste falhar.
  it("cobra os pisos na junção das fatias, e zera só dentro delas", () => {
    // Só o código: os comentários do YAML falam das duas coisas juntas.
    const semComentario = ci
      .split("\n")
      .filter((l) => !l.trim().startsWith("#"))
      .join("\n");
    const passos = semComentario.split(/\n\s*- name: /);
    const juncao = passos.filter((p) => p.includes("--merge-reports"));
    expect(juncao).toHaveLength(1);
    expect(juncao[0]).toContain("test:coverage");
    expect(juncao[0]).not.toContain("thresholds");
    for (const p of passos.filter((p) => p.includes("thresholds"))) {
      expect(p).toContain("--shard=");
    }
  });
});
