// @vitest-environment node
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// ---------- a armadilha que este arquivo tem de continuar evitando ----
// O `rls-uma-vez-por-consulta.sql` troca `auth.uid()` por
// `(select auth.uid())` nas políticas de RLS, lendo o catálogo em vez de
// listar as 66 à mão.
//
// A parte perigosa é a SEGUNDA execução. Depois do `alter policy`, o
// Postgres devolve o texto como `( SELECT auth.uid() AS uid)` — com
// SELECT MAIÚSCULO. Conferido num Postgres 16 local:
//
//   ANTES : (auth.uid() = user_id)
//   DEPOIS: (( SELECT auth.uid() AS uid) = user_id)
//
// Duas coisas decorrem disso, e as duas já quebraram uma versão deste
// arquivo durante a escrita:
//
//   1. um `replace` direto rodaria de novo sobre o texto já corrigido e
//      produziria `( SELECT (select auth.uid()) AS uid)`, aninhando a
//      cada execução;
//   2. um filtro `like '%select auth.uid()%'` não protege contra isso,
//      porque `LIKE` é sensível a maiúscula e o deparse escreve SELECT.
//
// Por isso o arquivo NORMALIZA de volta para `auth.uid()` antes de
// reescrever, e decide o que mexer tirando as ocorrências já corrigidas
// e vendo se sobrou alguma solta.
//
// Este teste não roda SQL. Ele guarda as três decisões que fazem o
// arquivo ser idempotente — que é o que ninguém relê antes de rodar a
// migração pela segunda vez.
const sql = readFileSync(
  resolve(import.meta.dirname, "../../../supabase/rls-uma-vez-por-consulta.sql"),
  "utf8"
);

describe("a migração de RLS sobrevive à segunda execução", () => {
  // Conta em vez de procurar: são DOIS caminhos (`qual` e `with_check`),
  // e proteger só um deixa o outro aninhando em silêncio. A primeira
  // versão deste teste passava com a normalização removida de um deles.
  const quantas = (re) => (sql.match(re) || []).length;

  it("normaliza os DOIS caminhos antes de reescrever", () => {
    expect(quantas(/regexp_replace\(coalesce\(p\.\w+/g)).toBe(2);
  });

  it("decide o que mexer tirando o que já está certo, e não comparando texto", () => {
    // A versão que comparava `nova_qual` com `p.qual` reescrevia as 66
    // políticas a CADA execução — o texto novo sai em minúscula e o
    // guardado volta em maiúscula, então a comparação nunca batia.
    expect(sql).not.toMatch(/nova_qual is distinct from p\.qual/);
    expect(quantas(/regexp_replace\(p\.\w+,/g), "os dois testes de `já está certa`").toBe(2);
  });

  it("a conferência final é insensível a maiúscula", () => {
    // `!~*` e `~*`, e não `like`: é o mesmo erro do item 2, agora na
    // consulta que diz se deu certo.
    expect(quantas(/!~\*\s*'select/g), "os dois `!~*` da conferência").toBe(2);
    expect(quantas(/[^!]~\*\s*'select/g), "os dois `~*` da conferência").toBe(2);
  });

  it("e ela exige zero políticas por linha", () => {
    expect(sql).toMatch(/por_linha/);
    expect(sql).toMatch(/uma_vez_por_consulta/);
  });
});

describe("o que o arquivo NÃO faz", () => {
  // Criar índice para as 8 chaves estrangeiras sem índice foi
  // deliberadamente deixado de fora: as tabelas têm de 0 a 886 linhas, o
  // planejador não usaria, e o projeto já tem 15 índices que ele nunca
  // tocou. Ver o PENDENTE.md.
  it("não cria índice nenhum", () => {
    expect(sql).not.toMatch(/create\s+index/i);
  });

  // `drop policy` recriaria a política e abriria uma janela sem RLS.
  // `alter policy` troca a expressão no catálogo, sem janela.
  it("não apaga política nenhuma para recriar", () => {
    expect(sql).not.toMatch(/drop\s+policy/i);
    expect(sql).toMatch(/alter policy/i);
  });
});
