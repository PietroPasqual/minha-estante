import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import {
  COLUNAS,
  COLUNAS_DO_BANCO,
  FORA_DA_TELA_DO_AMIGO,
  NUNCA_SAI_DO_DONO,
  TABELAS,
  selecao,
  type Tabela,
} from "@/dados/esquema";
import { colunasDoSql } from "./sql-do-repo";

const RAIZ = join(__dirname, "..");

function arquivosDeFonte(dir: string): string[] {
  const saida: string[] = [];
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) {
      saida.push(...arquivosDeFonte(caminho));
      continue;
    }
    if (/\.tsx?$/.test(nome) && !/\.test\.tsx?$/.test(nome)) saida.push(caminho);
  }
  return saida;
}

const escoposDe = (tabela: string): Record<string, readonly string[]> =>
  COLUNAS[tabela as keyof typeof COLUNAS] as unknown as Record<string, readonly string[]>;

describe("nenhuma coluna é inventada", () => {
  it("toda coluna pedida existe na tabela — foi assim que caíram três que eu tinha escrito de cabeça", () => {
    const inventadas: string[] = [];
    for (const [tabela, escopos] of Object.entries(COLUNAS)) {
      const reais = new Set<string>(COLUNAS_DO_BANCO[tabela as Tabela]);
      for (const [escopo, lista] of Object.entries(escopos)) {
        for (const coluna of lista as readonly string[]) {
          if (!reais.has(coluna)) inventadas.push(`${tabela}.${escopo} -> ${coluna}`);
        }
      }
    }
    expect(inventadas).toEqual([]);
  });

  it("toda coluna das duas listas de proibição existe", () => {
    const fantasmas: string[] = [];
    for (const mapa of [NUNCA_SAI_DO_DONO, FORA_DA_TELA_DO_AMIGO]) {
      for (const [tabela, lista] of Object.entries(mapa)) {
        const reais = new Set<string>(COLUNAS_DO_BANCO[tabela as Tabela]);
        for (const coluna of lista as readonly string[]) {
          if (!reais.has(coluna)) fantasmas.push(`${tabela} -> ${coluna}`);
        }
      }
    }
    expect(fantasmas).toEqual([]);
  });

  it("nenhuma tabela declara coluna repetida", () => {
    for (const [tabela, lista] of Object.entries(COLUNAS_DO_BANCO)) {
      expect(`${tabela}: ${lista.length}`).toBe(`${tabela}: ${new Set(lista).size}`);
    }
  });
});

describe("o que não pode descer para terceiro", () => {
  it("nenhuma coluna secreta aparece em escopo de amigo ou público", () => {
    const vazamentos: string[] = [];
    for (const [tabela, proibidas] of Object.entries(NUNCA_SAI_DO_DONO)) {
      const escopos = escoposDe(tabela);
      if (!escopos) continue;
      for (const escopo of ["deAmigo", "publicas"]) {
        const lista = escopos[escopo];
        if (!lista) continue;
        for (const proibida of proibidas as readonly string[]) {
          if (lista.includes(proibida)) vazamentos.push(`${tabela}.${escopo} -> ${proibida}`);
        }
      }
    }
    expect(vazamentos).toEqual([]);
  });

  it("a anotação privada, o token do link e o token de push não têm escopo de amigo nenhum", () => {
    expect(Object.keys(COLUNAS.obras_notas)).toEqual(["proprias"]);
    expect(Object.keys(COLUNAS.perfis_share)).toEqual(["proprias"]);
    expect(Object.keys(COLUNAS.push_nativo)).toEqual(["proprias"]);
  });

  it("o token de push nunca desce nem para o próprio dono", () => {
    expect(COLUNAS.push_nativo.proprias as readonly string[]).not.toContain("token");
  });

  it("o que a tela do amigo não desenha também não é pedido", () => {
    const pedidas = COLUNAS.obras.deAmigo as readonly string[];
    for (const coluna of FORA_DA_TELA_DO_AMIGO.obras) {
      expect(pedidas).not.toContain(coluna);
    }
  });
});

describe("a forma das seleções", () => {
  it("a lista do amigo é subconjunto da própria", () => {
    const proprias = new Set<string>(COLUNAS.obras.proprias);
    const forasteiras = (COLUNAS.obras.deAmigo as readonly string[]).filter(
      (coluna) => !proprias.has(coluna)
    );
    expect(forasteiras).toEqual([]);
  });

  it("a pública é subconjunto da do amigo", () => {
    const deAmigo = new Set<string>(COLUNAS.obras.deAmigo);
    const forasteiras = (COLUNAS.obras.publicas as readonly string[]).filter(
      (coluna) => !deAmigo.has(coluna)
    );
    expect(forasteiras).toEqual([]);
  });

  it("a seleção sai sem espaço, que o PostgREST não perdoa", () => {
    expect(selecao("obras", "deAmigo")).not.toMatch(/\s/);
    expect(selecao("obras", "deAmigo")).toContain(",");
  });

  it("push_nativo está entre as tabelas conhecidas", () => {
    expect(TABELAS).toContain("push_nativo");
  });
});

describe("nenhuma consulta do app usa curinga", () => {
  it('não há select("*") nem select=* em fonte nenhuma', () => {
    const culpados: string[] = [];
    for (const caminho of arquivosDeFonte(RAIZ)) {
      const fonte = readFileSync(caminho, "utf8");
      if (/\.select\(\s*["'`]\s*\*/.test(fonte)) culpados.push(`${caminho} (select("*"))`);
      if (/select=\*/.test(fonte)) culpados.push(`${caminho} (select=*)`);
    }
    expect(culpados).toEqual([]);
  });
});

// ---------- o SQL do repositório decide, e não a minha transcrição ----------
// O teste de cima confere as listas de escopo contra `COLUNAS_DO_BANCO`.
// Isso pega escopo inventado e não pega nada mais: `COLUNAS_DO_BANCO` era
// oráculo de si mesmo. Quando fui ler `metas` para a meta da semana, a
// coluna que eu tinha escrito era `feitos` e a real é `lidos` — o insert
// voltaria 42703 e a meta nunca subiria, sem nada na tela dizendo isso.
// Sete tabelas divergiam. Aqui o oráculo é supabase/*.sql.
describe("COLUNAS_DO_BANCO bate com o SQL do repositório", () => {
  const reais = colunasDoSql();

  it("o parser encontra as tabelas que o app usa", () => {
    const ausentes = TABELAS.filter((t) => !reais[t]);
    expect(ausentes).toEqual([]);
  });

  it("o parser lê uma tabela conhecida por inteiro — senão ele aprovaria tudo", () => {
    expect([...(reais.leituras?.colunas ?? [])].sort()).toEqual([
      "created_at",
      "delta",
      "id",
      "obra_id",
      "user_id",
    ]);
  });

  it.each(TABELAS)("nenhuma coluna de %s foi inventada nem esquecida", (tabela) => {
    const doSql = reais[tabela];
    const minhas = COLUNAS_DO_BANCO[tabela];
    expect([...(doSql?.colunas ?? [])].sort()).toEqual([...minhas].sort());
  });
});
