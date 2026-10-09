import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { limparNick } from "../lib/helpers";

// ---------- o limite que só existe no JavaScript não é limite ----------
// Vários tetos do app moram só no cliente, e o cliente é de quem envia:
// com o token da própria conta dá para chamar o PostgREST direto e
// gravar capítulo negativo, nome de 10 MB, mil tags. Não é ataque
// sofisticado — é uma linha de `curl`. E não precisa de má intenção: um
// import mal formatado faz o mesmo.
//
// O `integridade.sql` fecha essa porta. Este teste guarda o outro lado
// do acordo: o que o app produz tem de caber no que o banco aceita,
// senão a regra nova recusa gravação legítima e a pessoa perde dado sem
// aviso nenhum.

const SQL = readFileSync(
  join(import.meta.dirname, "..", "..", "..", "supabase", "integridade.sql"),
  "utf8"
);

/**
 * O número que uma regra do SQL usa, lido do próprio arquivo. `campo` é
 * o texto exato que aparece antes do `<=` — inclusive os parênteses do
 * `char_length(...)`, que é onde a primeira versão disto tropeçou.
 */
const tetoDe = (regra, campo) => {
  const bloco = SQL.split(`conname = '${regra}'`)[1];
  expect(bloco, `regra "${regra}" não existe no integridade.sql`).toBeTruthy();
  const trecho = bloco.split("not valid")[0];
  const escapado = campo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = trecho.match(new RegExp(`${escapado}\\s*<=\\s*(\\d+)`));
  expect(m, `"${campo}" sem teto em ${regra}`).toBeTruthy();
  return Number(m[1]);
};

describe("toda regra do integridade.sql é aditiva", () => {
  // `not valid` é o que impede o script de parar no meio por causa de
  // uma linha antiga fora do limite — e de pedir bloqueio num banco no ar.
  it("todas nascem NOT VALID", () => {
    const adicionadas = SQL.match(/add constraint (\w+)/g) || [];
    const naoValidadas = SQL.match(/not valid;/g) || [];
    expect(adicionadas.length).toBeGreaterThan(5);
    expect(naoValidadas).toHaveLength(adicionadas.length);
  });

  // Regra 8 e 9 da auditoria: nada apaga, nada muda o que já existe.
  it("não apaga, não altera e não reescreve nada", () => {
    const semComentarios = SQL.split("\n")
      .filter((l) => !l.trim().startsWith("--"))
      .join("\n");
    expect(semComentarios).not.toMatch(/\b(drop|delete|truncate|update)\b/i);
  });

  it("pode rodar duas vezes: toda regra é condicional", () => {
    const adicoes = (SQL.match(/add constraint/g) || []).length;
    const guardas = (SQL.match(/if not exists \(select 1 from pg_constraint/g) || []).length;
    expect(guardas).toBe(adicoes);
  });
});

describe("o que o app escreve cabe no que o banco vai aceitar", () => {
  // `config/useSalvarConta.js` faz `bio.trim().slice(0, 300)` — o corte
  // saiu do `ConfiguracoesTab.jsx` quando a aba virou índice e painéis.
  it("a bio cortada pelo app cabe no teto do banco", () => {
    const tab = readFileSync(
      join(import.meta.dirname, "..", "features", "perfil", "config", "useSalvarConta.js"),
      "utf8"
    );
    const m = tab.match(/bio\.trim\(\)\.slice\(0,\s*(\d+)\)/);
    expect(m, "o app deixou de cortar a bio").toBeTruthy();
    expect(Number(m[1])).toBeLessThanOrEqual(tetoDe("perfis_textos_check", "char_length(bio)"));
  });

  // `limparNick` corta em 20; o banco aceita de 3 a 30.
  it("o @nick que o app gera cabe na faixa do banco", () => {
    const gerado = limparNick("U".repeat(200));
    expect(gerado.length).toBeLessThanOrEqual(
      tetoDe("perfis_textos_check", "char_length(username)")
    );
    expect(gerado.length).toBeGreaterThanOrEqual(3);
  });

  // O teto de `delta` acompanha o de `chapter` de propósito: digitar o
  // capítulo direto registra leitura com `novo - antes`, e uma correção
  // grande é gravação legítima.
  it("o delta possível nunca passa do teto", () => {
    const capMax = tetoDe("obras_chapter_check", "chapter");
    const deltaMax = tetoDe("leituras_delta_check", "delta");
    expect(
      deltaMax,
      "uma correção de capítulo grande viraria leitura recusada em silêncio"
    ).toBeGreaterThanOrEqual(capMax);
  });

  // O app só grava leitura com delta positivo — `registrarNoHistorico`
  // sai cedo com `!(delta > 0)`. Se isso mudar, a regra do banco passa a
  // recusar, e é melhor descobrir aqui.
  it("o app nunca registra leitura com delta zero ou negativo", () => {
    const slice = readFileSync(join(import.meta.dirname, "..", "store", "estanteSlice.js"), "utf8");
    expect(slice).toMatch(
      /registrarNoHistorico:\s*\(id,\s*delta,\s*apenasFila\s*=\s*false(?:,\s*identidade\s*=\s*\{\})?\)\s*=>\s*\{\s*\n\s*if\s*\(!\(delta > 0\)\)\s*return;/
    );
    expect(SQL).toMatch(/delta > 0/);
  });

  it("o nome de obra que o formulário aceita cabe no teto", () => {
    expect(tetoDe("obras_name_check", "char_length(name)")).toBeGreaterThanOrEqual(300);
  });
});

describe("as regras que a auditoria pediu estão todas lá", () => {
  it.each([
    ["capítulo não negativo", /chapter >= 0/],
    ["delta positivo", /delta > 0/],
    ["visitas não negativas", /total >= 0/],
    ["quantidade de tags", /array_length\(tags, 1\), 0\) <= \d+/],
    ["tamanho de cada tag", /maior_texto\(tags\) <= \d+/],
    ["quantidade de volumes", /jsonb_array_length\(volumes\) <= \d+/],
    ["estrutura dos volumes", /@\.v\.type\(\) != "number"/],
    ["tamanho do endpoint de push", /char_length\(endpoint\) between/],
    ["tamanho das chaves de push", /char_length\(p256dh\) between/],
    ["limite de URLs", /char_length\(cover_url\) <= \d+/],
    ["limite de série", /char_length\(serie\) <= \d+/],
  ])("%s", (_nome, padrao) => {
    expect(SQL).toMatch(padrao);
  });
});
