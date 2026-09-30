// @vitest-environment node
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

// ---------- o nome da coluna, que o `tsc` não alcança ----------
// Este é O defeito que o M2 existe para atacar: `.select("cover_url")`
// com o nome errado só falha em produção, porque o cliente do Supabase é
// dublê em todos os 3133 testes.
//
// A primeira tentativa foi resolver no sistema de tipos, dando o
// `Database` genérico ao `createClient`. FUNCIONA — o `tsc` passa a
// dizer "column 'textoo' does not exist on 'obras_notas'" —, mas o
// analisador de `select()` do supabase-js é feito de tipos de template
// literal e DESISTE por volta da quinta coluna: a partir daí ele acusa
// uma coluna legítima como inexistente. As consultas reais deste app
// pedem cinco, seis e doze colunas, e a saída teria sido um `cast` em
// cada uma — ou seja, um buraco exatamente onde o erro se esconderia.
//
// Então o trabalho ficou dividido, e cada metade faz o que sabe fazer:
//
//   - o `// @ts-check` cuida da nossa lógica (nulo, aridade, campo que
//     não existe no `@typedef`);
//   - ESTE TESTE cuida do texto que vai para o banco, sem limite de
//     tamanho e em TODOS os services — inclusive os que ainda não têm
//     `@ts-check`.

const RAIZ = resolve(process.cwd(), "src/services");
const TIPOS = readFileSync(resolve(process.cwd(), "src/tipos/tabelas.js"), "utf8");

// ---------- de qual `@typedef` sai cada tabela ----------
// Escrito à mão, e não deduzido: o nome do tipo não é o nome da tabela,
// e adivinhar por semelhança falharia calado no dia em que alguém
// renomeasse um dos dois.
const TIPO_DA_TABELA = {
  obras: "ObraLinha",
  obras_notas: "ObraNota",
  perfis: "PerfilLinha",
  perfis_share: "PerfilShare",
  amizades: "Amizade",
  grupos: "Grupo",
  grupo_membros: "GrupoMembro",
  curtidas: "Curtida",
  seguidores: "Seguidor",
  visitas: "Visita",
  push_inscricoes: "PushInscricao",
  denuncias: "Denuncia",
  bloqueios: "Bloqueio",
  depoimentos: "Depoimento",
  // Entrou quando a ficha da descoberta passou a LER o catálogo — até
  // então `midias` só era escrita pela função `vincular_midia`, e uma
  // chamada de RPC não tem nome de coluna para conferir.
  midias: "MidiaLinha",
  molduras_cedidas: "MolduraCedida",
};

// Tabelas que ainda não ganharam `@typedef`. A lista é explícita de
// propósito: uma tabela nova aparece aqui como falha, e a falha diz
// exatamente o que fazer — escrever o tipo dela. Ver `jsconfig.json`
// para a ordem em que os services entram.
const SEM_TIPO_AINDA = new Set([
  "atividades",
  "buscas",
  "colecoes",
  "comentarios",
  "curtidas_atividade",
  "erros",
  "grupo_mensagens",
  "leituras",
  "mensagens",
  "metas",
]);

function arquivos(dir) {
  const saida = [];
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) saida.push(...arquivos(caminho));
    else if (/\.js$/.test(nome) && !/\.test\.js$/.test(nome)) saida.push(caminho);
  }
  return saida;
}

// As colunas declaradas num `@typedef`, lidas das linhas `@property`.
// O nome pode vir entre colchetes (opcional) — `[avatar_url]`.
function colunasDo(tipo) {
  const bloco = TIPOS.split("@typedef").find((t) => new RegExp(`\\}\\s*${tipo}\\b`).test(t));
  if (!bloco) return null;
  const nomes = [...bloco.matchAll(/@property\s+\{[^}]*\}\s+\[?([A-Za-z_][\w]*)\]?/g)];
  return new Set(nomes.map((m) => m[1]));
}

// ---------- achar o par tabela → colunas ----------
// A cadeia do PostgREST é `sb.from("x").select("a,b").eq("c", …)`, e ela
// se quebra em várias linhas. O pedaço lido vai de um `from(` até o
// próximo: é o alcance de uma consulta neste arquivo.
const PEDIDOS = /\.from\("(\w+)"\)/g;

function consultas(codigo) {
  const achados = [];
  const marcas = [...codigo.matchAll(PEDIDOS)];
  marcas.forEach((m, i) => {
    const inicio = m.index;
    const fim = i + 1 < marcas.length ? marcas[i + 1].index : codigo.length;
    achados.push({
      tabela: m[1],
      // `storage.from(...)` não é tabela: o que vem antes diz qual é qual
      balde: /storage\s*$/.test(codigo.slice(Math.max(0, inicio - 20), inicio)),
      trecho: codigo.slice(inicio, fim),
    });
  });
  return achados;
}

// As colunas de um `select("a, b, obras(c,d)")`. O que está dentro de
// parênteses é de OUTRA tabela (junção) e fica de fora — conferi-lo
// exigiria seguir a relação, que é trabalho para quando as tabelas do
// feed entrarem.
function colunasPedidas(trecho) {
  const fora = [];
  for (const m of trecho.matchAll(/\.select\(\s*"([^"]*)"/g)) {
    const bruto = m[1];
    if (!bruto || bruto === "*") continue;
    // remove `tabela(...)` inteiro antes de separar por vírgula
    const semJuncao = bruto.replace(/\w+\([^)]*\)/g, "");
    for (const parte of semJuncao.split(",")) {
      const nome = parte.trim().replace(/^.*:/, ""); // apelido `a:b`
      if (nome && /^[a-z_][\w]*$/.test(nome) && nome !== "count") fora.push(nome);
    }
  }
  return fora;
}

// `.eq("user_id", …)`, `.in(…)`, `.order(…)`: o primeiro argumento é
// sempre uma coluna, e errar nele dá o mesmo 42703.
function colunasFiltradas(trecho) {
  const fora = [];
  for (const m of trecho.matchAll(/\.(eq|neq|gt|gte|lt|lte|in|like|ilike|order)\(\s*"([^"]+)"/g))
    fora.push(m[2]);
  return fora;
}

const TODAS = arquivos(RAIZ).flatMap((caminho) =>
  consultas(readFileSync(caminho, "utf8")).map((c) => ({ ...c, caminho }))
);

describe("as consultas conhecem as tabelas", () => {
  it("achou consultas para conferir", () => {
    expect(TODAS.length).toBeGreaterThan(30);
  });

  // Tabela nova sem `@typedef` cai aqui, e a falha diz o que fazer.
  it("toda tabela usada tem tipo, ou está na lista do que falta", () => {
    const desconhecidas = TODAS.filter(
      (c) => !c.balde && !TIPO_DA_TABELA[c.tabela] && !SEM_TIPO_AINDA.has(c.tabela)
    ).map((c) => `${c.tabela} (${c.caminho.split("/").pop()})`);
    expect([...new Set(desconhecidas)]).toEqual([]);
  });

  // A lista do que falta não pode virar depósito: uma tabela que ganhou
  // tipo tem de sair de lá, senão ela deixa de ser conferida em silêncio.
  it("a lista do que falta não guarda tabela que já tem tipo", () => {
    const repetidas = [...SEM_TIPO_AINDA].filter((t) => TIPO_DA_TABELA[t]);
    expect(repetidas).toEqual([]);
  });
});

describe("os nomes de coluna existem", () => {
  const conferiveis = TODAS.filter((c) => !c.balde && TIPO_DA_TABELA[c.tabela]);

  it.each(conferiveis.map((c) => [c.tabela, c.caminho.split("/").pop(), c]))(
    "%s em %s",
    (tabela, _arquivo, consulta) => {
      const colunas = colunasDo(TIPO_DA_TABELA[tabela]);
      expect(colunas, `@typedef ${TIPO_DA_TABELA[tabela]} não encontrado`).toBeTruthy();
      const pedidas = [...colunasPedidas(consulta.trecho), ...colunasFiltradas(consulta.trecho)];
      const erradas = pedidas.filter((nome) => !colunas.has(nome));
      expect(erradas, `coluna que ${tabela} não tem`).toEqual([]);
    }
  );
});
