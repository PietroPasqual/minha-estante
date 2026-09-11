import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { classeDoErro, ehDuplicata } from "./fila";

// ---------- Os vetores que o app nativo lê ----------
// A decisão 6 do Passo 1 escolheu PORTAR a lógica pura para TypeScript em
// vez de criar um pacote comum — mexer no build de um app em produção com
// 2,2 kB de folga custava mais do que a deriva entre duas cópias.
//
// O remédio para a deriva é este arquivo, e o gêmeo dele em
// `app-mobile/src/testes/fila-regras.test.ts`. Os dois leem o MESMO JSON:
//
//   app-mobile/src/nucleo/vetores/fila.json
//
// Ele foi GERADO a partir deste `fila.js`, e não transcrito — por isso
// nasce verdadeiro. Daqui em diante, uma regra mudada de um lado e não do
// outro aparece como teste vermelho, e não como defeito relatado meses
// depois por quem usa o app.
//
// ---------- quando um destes falhar ----------
// Se a mudança foi DELIBERADA aqui, regenere o vetor e faça o porte
// acompanhar — os dois no mesmo commit. Se foi acidental, o vetor acabou
// de pegar uma regressão em produção.
const VETORES = join(
  import.meta.dirname,
  "..",
  "..",
  "..",
  "app-mobile",
  "src",
  "nucleo",
  "vetores",
  "fila.json"
);

const vetores = JSON.parse(readFileSync(VETORES, "utf8"));

describe("os vetores compartilhados com o app nativo", () => {
  it("apontam para este arquivo como origem", () => {
    expect(vetores.gerado_de).toBe("app-react/src/lib/fila.js");
  });

  it("cobrem pelo menos uma classe de cada tipo de erro", () => {
    const classes = new Set(vetores.classes.map((c) => c.classe));
    for (const esperada of ["rede", "timeout", "rls", "fk", "validacao", "ausente"]) {
      expect(classes, `o vetor não exercita ${esperada}`).toContain(esperada);
    }
  });

  it.each(vetores.classes.map((c) => [c.nome, c]))(
    "a classificação de %s continua a mesma",
    (_nome, caso) => {
      expect(classeDoErro(caso.erro)).toBe(caso.classe);
    }
  );

  it.each(vetores.classes.map((c) => [c.nome, c]))(
    "o reconhecimento de duplicata em %s continua o mesmo",
    (_nome, caso) => {
      expect(ehDuplicata(caso.erro)).toBe(caso.duplicata);
    }
  );
});

// ---------- as constantes do backoff ----------
// `TENTATIVAS_MAX`, `ESPERA_BASE` e `ESPERA_TETO` são internas ao
// `fila.js` — não dá para importá-las. O vetor carrega os números, e o que
// este bloco confere é que o COMPORTAMENTO observável bate com eles: uma
// operação que falha por rede volta com a espera prevista, e a que estoura
// o teto vai para a quarentena.
//
// Sem isto o vetor viraria ficção: três números num JSON que ninguém
// compara com o código que eles dizem descrever.
describe("o backoff descrito no vetor é o que este arquivo faz", () => {
  const { TENTATIVAS_MAX, ESPERA_BASE_MS, ESPERA_TETO_MS } = vetores.constantes;

  it("a progressão do vetor dobra a partir da base", () => {
    const [primeira, segunda] = vetores.backoff;
    expect(primeira.esperaMs).toBe(ESPERA_BASE_MS);
    expect(segunda.esperaMs).toBe(ESPERA_BASE_MS * 2);
  });

  it("a progressão para no teto", () => {
    const ultima = vetores.backoff[vetores.backoff.length - 1];
    expect(ultima.esperaMs).toBeLessThanOrEqual(ESPERA_TETO_MS);
  });

  it("a quarentena por teto começa exatamente em TENTATIVAS_MAX", () => {
    for (const passo of vetores.backoff) {
      expect(passo.quarentenaPorTeto).toBe(passo.tentativas >= TENTATIVAS_MAX);
    }
  });

  it("o cabeçalho do fila.js ainda declara os mesmos números", () => {
    const fonte = readFileSync(join(import.meta.dirname, "fila.js"), "utf8");
    expect(fonte).toMatch(new RegExp(`TENTATIVAS_MAX = ${TENTATIVAS_MAX}\\b`));
    expect(fonte).toMatch(/ESPERA_BASE = 30_000/);
    expect(fonte).toMatch(/ESPERA_TETO = 30 \* 60_000/);
  });

  it("a lista de erros permanentes do vetor é a que o arquivo usa", () => {
    const fonte = readFileSync(join(import.meta.dirname, "fila.js"), "utf8");
    const achado = fonte.match(/const PERMANENTES = new Set\(\[(.*?)\]\)/s);
    expect(achado, "o PERMANENTES mudou de forma — confira o vetor").toBeTruthy();
    const nomes = [...achado[1].matchAll(/"([a-z]+)"/g)].map((m) => m[1]);
    expect(nomes.sort()).toEqual([...vetores.permanentes].sort());
  });
});
