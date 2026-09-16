import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { CONQUISTAS } from "./conquistas";
import { IDS_DAS_MOLDURAS } from "./molduras";

// ---------- três listas que existem em dois lugares ----------
// O `supabase/perfil-fase-2.sql` guarda as listas fechadas em funções
// `immutable`, e o app guarda as mesmas listas em JavaScript. Não dá
// para ter uma só: o CHECK precisa da lista dentro do banco, e a tela
// precisa dela dentro do bundle.
//
// O que dá é CONFERIR. Este arquivo lê o .sql como texto e compara.
// Divergir derrubaria o build — que é o ponto: uma lista duplicada e não
// conferida vira duas listas diferentes na primeira distração, e o
// sintoma aparece longe da causa (a gravação falha com "violates check
// constraint" numa tela que não menciona SQL).
//
// É o mesmo desenho do `paleta-e-sql.test.js`, que já faz isso para as
// cores e para os nomes de conquista do `titulo`.
const SQL = readFileSync(resolve(process.cwd(), "..", "supabase", "perfil-fase-2.sql"), "utf8");

// A lista de uma função `x_valid[ao](id) ... select id in ( 'a', 'b' )`.
// Devolve `null` quando a função não existe, para o `it` de cima poder
// dizer "sumiu" em vez de comparar contra vazio.
const listaDaFuncao = (nome) => {
  const m = SQL.match(
    new RegExp(
      `function public\\.${nome}\\([^)]*\\)[\\s\\S]*?select id in \\(([\\s\\S]*?)\\)\\s*\\$\\$`
    )
  );
  if (!m) return null;
  return [...m[1].matchAll(/'((?:[^']|'')+)'/g)].map((x) => x[1].replace(/''/g, "'"));
};

// As molduras JÁ têm arquivo próprio (Etapa 2), então a lista vem de lá
// — que é o ponto deste teste: comparar as DUAS fontes de verdade, e não
// uma delas com uma cópia escrita à mão aqui.
//
// Os módulos ainda não (Etapa 8). Até lá a lista esperada mora aqui, e é
// isso que impede o SQL de mudar sozinho no meio do caminho; quando o
// arquivo existir, esta constante vira `import` também.
const MODULOS = [
  // família 1 — identidade e momento
  "destaques",
  "streak",
  "titulo",
  "no-ar",
  "lendo-agora",
  "obra-da-vez",
  // família 2 — o acervo
  "stats-anime",
  "stats-manga",
  "diario",
  "favoritos",
  "amigos",
  "maratona",
  "lista-destaque",
  "depoimentos",
];

describe("as conquistas do banco são as do app", () => {
  const doSql = listaDaFuncao("conquista_valida");

  it("a função existe no arquivo", () => {
    expect(doSql, "sem ela as insígnias voltam a aceitar texto livre").toBeTruthy();
  });

  it("a lista do SQL é a de CONQUISTAS, por id", () => {
    expect([...doSql].sort()).toEqual([...CONQUISTAS.map((c) => c.id)].sort());
  });

  // Mensagem própria, e não só "as listas diferem": esta diz O QUE fazer.
  it("nenhuma conquista nova ficou de fora do banco", () => {
    const faltando = CONQUISTAS.map((c) => c.id).filter((id) => !doSql.includes(id));
    expect(
      faltando,
      "conquista que o app oferece como insígnia e o banco recusa — " +
        "acrescente ao `conquista_valida` do perfil-fase-2.sql e rode a migração de novo"
    ).toEqual([]);
  });
});

describe("as molduras do banco são as do app", () => {
  const doSql = listaDaFuncao("moldura_valida");

  it("a função existe no arquivo", () => {
    expect(doSql).toBeTruthy();
  });

  it("a lista bate", () => {
    expect([...doSql].sort()).toEqual([...IDS_DAS_MOLDURAS].sort());
  });
});

describe("os módulos do banco são os do app", () => {
  const doSql = listaDaFuncao("modulo_valido");

  it("a função existe no arquivo", () => {
    expect(doSql).toBeTruthy();
  });

  it("a lista bate", () => {
    expect([...doSql].sort()).toEqual([...MODULOS].sort());
  });

  // O Hero é o cabeçalho do perfil: ele não se move nem se esconde, e
  // por isso não é módulo. Se alguém o acrescentar à lista do banco sem
  // pensar nisso, a ordem passaria a poder deixar o perfil sem nome.
  it("o hero não é um módulo", () => {
    expect(doSql).not.toContain("hero");
  });
});
