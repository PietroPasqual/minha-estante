import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

// ---------- o SQL do repositório é o oráculo ----------
// `COLUNAS_DO_BANCO` foi escrito à mão a partir destes arquivos, e o teste
// que o conferia comparava as listas de escopo CONTRA ELE — isto é, contra
// a própria transcrição. Sete tabelas divergiam e nada acusava.
//
// Este módulo lê os `create table` e os `alter table ... add column` de
// supabase/*.sql. Só ele é importado por teste; nada em runtime usa
// `node:fs` — por isso ele mora em src/testes, e não em src/dados.
export const PASTA_DO_SQL = join(__dirname, "..", "..", "..", "supabase");

const CORPO_DE_TABELA = /create table if not exists public\.(\w+)\s*\(([\s\S]*?)\n\s*\);/g;
const COLUNA_ADICIONADA =
  /alter table\s+(?:if exists\s+)?(?:only\s+)?public\.(\w+)\s+add column\s+(?:if not exists\s+)?(\w+)/gi;

const NAO_E_COLUNA =
  /^(primary key|unique|foreign key|constraint|check|references|like|exclude)\b/i;

function colunasDoCorpo(corpo: string): string[] {
  return corpo
    .split("\n")
    .map((linha) => linha.replace(/--.*/, "").trim())
    .filter((linha) => linha.length > 0 && !NAO_E_COLUNA.test(linha))
    .map((linha) => linha.split(/[\s(,]+/)[0] ?? "")
    .filter((nome) => /^[a-z_][a-z0-9_]*$/.test(nome));
}

export type ColunasReais = Record<string, { colunas: Set<string>; arquivo: string }>;

export function colunasDoSql(pasta: string = PASTA_DO_SQL): ColunasReais {
  const saida: ColunasReais = {};
  for (const nome of readdirSync(pasta)
    .filter((n) => n.endsWith(".sql"))
    .sort()) {
    const sql = readFileSync(join(pasta, nome), "utf8");
    for (const achado of sql.matchAll(CORPO_DE_TABELA)) {
      const tabela = achado[1] as string;
      const alvo = (saida[tabela] ??= { colunas: new Set(), arquivo: nome });
      for (const coluna of colunasDoCorpo(achado[2] as string)) alvo.colunas.add(coluna);
    }
    for (const achado of sql.matchAll(COLUNA_ADICIONADA)) {
      const alvo = saida[achado[1] as string];
      if (alvo) alvo.colunas.add(achado[2] as string);
    }
  }
  return saida;
}
