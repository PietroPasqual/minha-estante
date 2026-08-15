import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

// ---------- o token do link não mora mais em `perfis` ----------
// Ele morava. A política "perfil publico e publico" entregava a linha
// inteira do perfil para qualquer pessoa logada, token incluso, então o
// `share-em-tabela-propria.sql` moveu as duas colunas para uma tabela
// própria e o `share-remover-do-perfis.sql` as apagou do perfil.
//
// A primeira versão do `previa-do-link.sql` lia `perfis` e morreu no
// editor do painel com "column p.share_id does not exist" — escrita
// olhando a versão ANTIGA da `estante_publica`, a do
// `correcoes-seguranca.sql`, em vez da que está de pé. O arquivo velho
// continua no repositório (é o registro do que foi corrigido), e é
// justamente por isso que ele engana.
//
// Este teste é barato e pega exatamente esse erro antes de o SQL chegar
// ao painel.
const sql = fs.readFileSync(
  path.resolve(__dirname, "../../../supabase/previa-do-link.sql"),
  "utf8"
);

describe("a prévia lê a tabela certa", () => {
  it("busca o token na `perfis_share`", () => {
    expect(sql).toMatch(/from\s+public\.perfis_share/);
  });

  // O `\b` importa: sem ele, `public.perfis_share` casaria com
  // `public.perfis` e o teste passaria justamente no caso que ele existe
  // para pegar.
  it("não lê nada de `perfis`", () => {
    const semComentarios = sql
      .split("\n")
      .filter((l) => !l.trim().startsWith("--"))
      .join("\n");
    expect(semComentarios).not.toMatch(/public\.perfis\b(?!_share)/);
  });

  // As duas funções decidem a MESMA coisa — quem pode ver aquela estante
  // — e precisam decidir igual. Se um dia a `estante_publica` mudar de
  // fonte, esta tem de mudar junto, senão a prévia anuncia o que a
  // página nega (ou o contrário).
  it("usa a mesma condição de `share_enabled` da estante pública", () => {
    expect(sql).toMatch(/share_enabled\s*=\s*true/);
  });
});
