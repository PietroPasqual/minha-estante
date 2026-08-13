import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { resolve, join } from "node:path";

// ---------- a regra de camada, conferida em vez de combinada ----------
// `lib/` é onde moram as funções puras: elas rodam num teste sem banco,
// sem rede e sem React, e é isso que faz a suíte deste repositório ser
// rápida e determinística. `services/` é a única camada que FALA com o
// Supabase.
//
// A regra era só combinada, e já tinha sido quebrada uma vez: o
// `observador.js` morava em `lib/` e chamava `sb.from("erros").insert()`.
// Ninguém notou porque nada quebra — o import é válido, o teste passa, e
// o custo aparece só depois: quem for testar qualquer módulo de `lib/`
// passa a arrastar o cliente do Supabase junto, e a partir daí a
// pergunta "isto é puro?" deixa de ter resposta clara.
//
// ---------- por que `lib/supabase.js` é a exceção ----------
// Ele não fala com o banco: CRIA o cliente a partir das variáveis de
// ambiente, e é isso que os 20 arquivos de `services/` importam. É a
// definição, não o uso. Separar essas duas coisas é justamente o que
// permite esta conferência existir.
const RAIZ = resolve(process.cwd(), "src/lib");
const EXCECAO = "supabase.js";

const arquivosDeLib = () =>
  readdirSync(RAIZ, { withFileTypes: true })
    .flatMap((e) => {
      const caminho = join(RAIZ, e.name);
      return e.isDirectory() ? readdirSync(caminho).map((f) => join(caminho, f)) : [caminho];
    })
    .filter((f) => /\.jsx?$/.test(f) && !/\.test\.jsx?$/.test(f));

describe("lib/ não fala com o banco", () => {
  const arquivos = arquivosDeLib();

  it("a varredura acha os módulos de lib/", () => {
    // sem isto, uma pasta renomeada faria a conferência abaixo passar
    // sobre uma lista vazia — o jeito silencioso de este teste virar
    // enfeite
    expect(arquivos.length, "nenhum módulo encontrado em src/lib").toBeGreaterThan(20);
  });

  it("nenhum módulo importa o cliente, fora o que o define", () => {
    const culpados = arquivos
      .filter((f) => !f.endsWith(EXCECAO))
      .filter((f) => /from\s+["'][^"']*supabase["']/.test(readFileSync(f, "utf8")))
      .map((f) => f.slice(RAIZ.length + 1));
    expect(
      culpados,
      "isto é um service: mova para src/services/ em vez de importar o banco aqui"
    ).toEqual([]);
  });

  // O outro lado da regra: `lib/` também não desenha. Um import de React
  // aqui significa que a lógica e a tela voltaram a andar juntas.
  it("nenhum módulo importa React", () => {
    const culpados = arquivos
      .filter((f) => /from\s+["']react["']/.test(readFileSync(f, "utf8")))
      .map((f) => f.slice(RAIZ.length + 1));
    expect(culpados, "lib/ é lógica pura: componente e hook moram fora daqui").toEqual([]);
  });
});
