import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const sql = fs.readFileSync(path.resolve(__dirname, "../../../supabase/subpastas.sql"), "utf8");

describe("migração de subpastas", () => {
  it("é aditiva e preserva serie", () => {
    expect(sql).toMatch(/add column if not exists pasta_id/i);
    expect(sql).not.toMatch(/drop\s+column\s+(if\s+exists\s+)?serie/i);
    expect(sql).not.toMatch(/update\s+public\.obras[\s\S]*set\s+serie\s*=/i);
  });

  it("protege pastas por dono e não concede leitura anônima", () => {
    expect(sql.match(/create policy "pastas:/g)).toHaveLength(4);
    expect(sql).toMatch(/user_id\s*=\s*auth\.uid\(\)/i);
    expect(sql).toMatch(/revoke all on public\.pastas from anon/i);
  });

  it("impede ciclos, limita níveis e nunca apaga obras na exclusão", () => {
    expect(sql).toMatch(/ciclo de pastas não permitido/i);
    expect(sql).toMatch(/no máximo 8 níveis/i);
    expect(sql).not.toMatch(/delete\s+from\s+public\.obras/i);
    expect(sql).toMatch(/set pasta_id = null/i);
  });

  it("mantém a RPC restrita a usuários autenticados", () => {
    expect(sql).toMatch(/security definer[\s\S]*set search_path = public, pg_temp/i);
    expect(sql).toMatch(/grant execute on function public\.excluir_pasta\(uuid, text\) to authenticated/i);
  });
});
