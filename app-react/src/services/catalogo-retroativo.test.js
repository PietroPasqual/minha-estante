import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { normalizar } from "../lib/helpers";

const SQL = resolve(import.meta.dirname, "../../../supabase/catalogo-retroativo.sql");
const texto = readFileSync(SQL, "utf8");

// ---------- o retroativo do catálogo ----------
// `obras.midia_id` é o que diz que "Berserk" na minha estante e na sua
// são a mesma obra. Este arquivo cobre as promessas do script que
// preenche a coluna — as que dá para conferir lendo, e (quando há um
// Postgres à mão) as que só dá para conferir rodando.

describe("as promessas escritas no script", () => {
  // A promessa central, e a mais fácil de quebrar sem querer: ligar
  // errado é pior que não ligar, porque a obra passa a entrar na média
  // da comunidade da obra errada e ninguém tem como notar.
  it("só liga o que tem UMA mídia distinta candidata", () => {
    expect(texto).toContain("having count(distinct midia_id) = 1");
  });

  // "Berserk" existe como mangá e como anime, e são linhas diferentes
  // do catálogo. Sem esta condição, metade das estantes apontaria para
  // a linha errada.
  it("exige que o tipo bata no casamento por título", () => {
    expect(texto).toContain("t.tipo = o.tipo");
  });

  // ---------- e no casamento por LINK também ----------
  // Esta faltava, e a falta era um defeito de verdade: o id numérico do
  // MyAnimeList e o do TMDB são escopados pela espécie —
  // `myanimelist.net/manga/1` e `/anime/1` são obras diferentes com o
  // mesmo número. A expressão regular extrai só o número, então sem a
  // condição de tipo uma obra podia ser ligada, em definitivo, à mídia
  // errada. Reproduzido num Postgres antes de corrigir.
  it("exige que o tipo bata no casamento por link", () => {
    const porId = texto.slice(texto.indexOf("por_id as ("));
    expect(porId.slice(0, porId.indexOf("),"))).toContain("m.tipo = l.obra_tipo");
  });

  // Entre montar a lista e gravar pode ter passado um `vincular_midia`
  // de alguém usando o app. Quem escolheu à mão ganha de quem adivinhou.
  it("o update reconfere que a coluna continua nula", () => {
    const update = texto.slice(texto.indexOf("update public.obras o"));
    expect(update.slice(0, update.indexOf(";"))).toContain("o.midia_id is null");
  });

  // O catálogo é compartilhado por todas as contas: enchê-lo de
  // duplicata mal escrita a partir de título digitado à mão é pior que
  // deixá-lo vazio.
  it("não escreve em `midias` — só lê", () => {
    expect(texto).not.toMatch(/insert\s+into\s+public\.midias/i);
    expect(texto).not.toMatch(/update\s+public\.midias/i);
  });

  it("fica fora da instalação limpa (é retroativo de dados)", () => {
    const fora = readFileSync(
      resolve(import.meta.dirname, "../../../supabase/instalacao/nao-instala.txt"),
      "utf8"
    );
    expect(fora).toContain("catalogo-retroativo.sql:");
  });
});

// ---------- a régua tem de ser a MESMA dos dois lados ----------
// `normalizar()` em lib/helpers.js é o que a trilha e o ranking já usam
// para adivinhar equivalência por nome. Se a versão SQL divergir, a
// estante e o catálogo passam a discordar sobre o que é a mesma obra —
// e o sintoma seria um "em comum" que a trilha vê e o catálogo não.
//
// Só roda com um Postgres à mão, como o `instalacao-limpa.test.js`:
//     DATABASE_URL_TESTE=postgres://… npm test
const URL = process.env.DATABASE_URL_TESTE;

describe.runIf(URL)("normalizar_titulo() bate com normalizar() do navegador", () => {
  // ---------- o teste instala a própria função, e em pg_temp ----------
  // Este script fica de FORA da instalação limpa de propósito (é
  // retroativo de dados), então não dá para contar que a função esteja
  // no banco. E depender de uma versão já instalada faria o teste
  // aprovar a régua velha depois de alguém corrigir a do arquivo — que
  // é exatamente o defeito que ele existe para pegar.
  //
  // ---------- por que pg_temp, e não public ----------
  // O `instalacao-limpa.test.js` derruba e recria o schema `public` no
  // MESMO banco. Rodando os dois em paralelo (o vitest faz isso), a
  // função criada aqui era apagada no meio do caminho e o teste falhava
  // sem que nada estivesse errado — o pior tipo de teste, o que
  // reclama do que está certo.
  //
  // `pg_temp` é da sessão: nenhum `drop schema public` a alcança, e ela
  // some sozinha quando o `psql` termina. Criar e consultar na mesma
  // invocação é o que garante que seja a MESMA sessão.
  const definicao = () => {
    const inicio = texto.indexOf("create or replace function public.normalizar_titulo");
    return texto
      .slice(inicio, texto.indexOf("$$;", inicio) + 3)
      .replace("public.normalizar_titulo", "pg_temp.normalizar_titulo");
  };

  // Casos escolhidos pelo que quebra: acento, pontuação, dois-pontos de
  // subtítulo, caixa, espaço duplo, algarismo, e o que a normalização
  // ESVAZIA (que é o motivo do comprimento mínimo lá no script).
  const CASOS = [
    "Berserk",
    "Kimetsu no Yaiba",
    "Demon Slayer: Kimetsu no Yaiba",
    "SPY×FAMILY",
    "Re:Zero kara Hajimeru Isekai Seikatsu",
    "  espaços    demais  ",
    "Açúcar, Canção & Ódio",
    "Ō-oku",
    "JoJo's Bizarre Adventure — Part 7",
    "86 EIGHTY-SIX",
    "A+",
    "★",
    "",
    // Estas NÃO decompõem em NFD: o navegador as transforma em ESPAÇO,
    // e a régua SQL tem de fazer o mesmo. Traduzi-las para `a`/`o`/`s`
    // deixaria o SQL mais permissivo que o navegador — o lado errado de
    // errar, e o motivo de a lista do `translate` ter um limite exato.
    "Æon Flux",
    "Størst av alt",
    "Straße",
  ];

  // ---------- o separador é um caractere de controle ----------
  // `\x01` não aparece em título de obra nenhum. Com o `|` do padrão,
  // um título que contivesse a barra viraria três campos; com separador
  // vazio, os dois campos viram um só. Nos dois casos a comparação
  // passaria a comparar lixo — e um teste de régua que passa comparando
  // lixo é pior que nenhum.
  const SEP = "\x01";

  it("os dois devolvem exatamente o mesmo texto", () => {
    // Uma ida ao banco só, com os casos como linhas: dezesseis chamadas
    // separadas seriam dezesseis processos de `psql`.
    const valores = CASOS.map((c) => `(${literal(c)})`).join(",");
    const saida = execFileSync(
      "psql",
      [
        URL,
        "-tA",
        // `-q`: sem ele, o "CREATE FUNCTION" da definição sai junto com
        // as linhas do select e vira uma linha a mais na comparação.
        "-q",
        `-F${SEP}`,
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
        `${definicao()} select v, pg_temp.normalizar_titulo(v) from (values ${valores}) t(v)`,
      ],
      { encoding: "utf8" }
    );

    // Uma linha por caso, na ordem em que foram mandados. O par
    // (entrada, saída) é conferido inteiro em vez de procurar a entrada
    // num mapa: assim o teste falha se a ordem mudar, em vez de calar.
    const pares = saida
      .replace(/\n$/, "")
      .split("\n")
      .map((l) => l.split(SEP));
    expect(pares).toHaveLength(CASOS.length);

    for (const [i, caso] of CASOS.entries()) {
      const [entrada, doBanco] = pares[i];
      expect(entrada, `linha ${i}`).toBe(caso);
      expect(doBanco, `entrada: ${JSON.stringify(caso)}`).toBe(normalizar(caso));
    }
  });
});

// Aspas simples dobradas — o script nunca recebe entrada de fora, mas
// um teste que monta SQL por concatenação sem escapar é um exemplo ruim
// deixado no repositório.
function literal(s) {
  return `'${String(s).replace(/'/g, "''")}'`;
}
