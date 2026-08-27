// @vitest-environment node
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import config from "../../vite.config.js";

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
const resolvido = typeof config === "function" ? config({ mode: "test", command: "serve" }) : config;

const pisos = resolvido.test.coverage.thresholds;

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
});
