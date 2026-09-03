// @vitest-environment node
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// ---------- o afrouxamento que a exclusão de conta precisa ----------
// A seção 4.2 do `EXCLUSAO-DE-CONTA.md` decidiu que a denúncia FICA e o
// `denunciante_id` vira nulo. O `update` que faz isso não roda hoje:
// a coluna é `not null` — conferido no banco em 03/09/2026.
//
// Este arquivo é a linha que destrava. E é justamente por ser uma linha
// só que ele é fácil de estragar: alguém "aproveita a migração" para
// anonimizar o que já está lá, ou troca o `drop not null` por um `set`
// que faz o oposto.
const raiz = resolve(import.meta.dirname, "../../..");
const sql = readFileSync(resolve(raiz, "supabase/denuncias-denunciante-anulavel.sql"), "utf8");

// ---------- comentário não é código ----------
// A primeira versão destes testes casava com o arquivo inteiro, e um
// deles passou com a conferência REMOVIDA: a palavra `is_nullable`
// ainda aparecia no comentário que explica de onde ela vem. O teste
// media a prosa, não o que o Postgres executa.
const executavel = sql
  .split("\n")
  .filter((l) => !l.trim().startsWith("--"))
  .join("\n");
const ordem = readFileSync(resolve(raiz, "supabase/instalacao/ordem.txt"), "utf8");

describe("o que a migração faz", () => {
  it("afrouxa o `denunciante_id`, e é só isso", () => {
    expect(executavel).toMatch(/alter\s+column\s+denunciante_id\s+drop\s+not\s+null/i);
  });

  // O oposto do que se quer, e a uma palavra de distância.
  it("não APERTA coluna nenhuma", () => {
    expect(executavel).not.toMatch(/set\s+not\s+null/i);
  });

  // ---------- anonimizar é `update`, e não é aqui ----------
  // Quem anula o id é a `apagar-conta`, para a conta certa, no momento
  // em que a pessoa pediu. Um `update` nesta migração anonimizaria
  // denúncia de gente que não pediu para sair — e é irreversível.
  it("não anula nada de ninguém", () => {
    expect(executavel).not.toMatch(/\bupdate\s+public\.denuncias/i);
    expect(executavel).not.toMatch(/\bdelete\s+from/i);
  });

  it("não apaga nem recria a tabela", () => {
    expect(executavel).not.toMatch(/\bdrop\s+table/i);
    expect(executavel).not.toMatch(/\btruncate\b/i);
  });

  it("avisa o PostgREST, senão o schema em cache continua dizendo not null", () => {
    expect(executavel).toMatch(/notify\s+pgrst/i);
  });

  // Um `alter table` sem conferência é uma migração que ninguém sabe se
  // pegou — o mesmo padrão dos outros arquivos do `supabase/`.
  it("termina conferindo as duas colunas", () => {
    expect(executavel).toMatch(/is_nullable/);
    expect(executavel).toMatch(/denunciante_id/);
    expect(executavel).toMatch(/alvo_dono_id/);
  });
});

describe("onde ela entra na instalação", () => {
  // Depois da tabela, e não junto da exclusão de conta: o
  // `denuncias.sql` ainda cria a coluna como `not null`, então sem esta
  // linha o esquema instalado não bate com o decidido.
  it("vem depois do `denuncias.sql`", () => {
    const linhas = ordem
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"));
    const tabela = linhas.indexOf("denuncias.sql");
    const afrouxa = linhas.indexOf("denuncias-denunciante-anulavel.sql");
    expect(tabela, "o denuncias.sql saiu da ordem").toBeGreaterThanOrEqual(0);
    expect(afrouxa, "a migração não está na ordem").toBeGreaterThan(tabela);
  });
});
