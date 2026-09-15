// @vitest-environment node
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { IDS_DA_PALETA } from "./paletaPerfil";
import { CONQUISTAS } from "./conquistas";

// ---------- duas listas, e nenhum jeito de o banco avisar ----------
// O `supabase/aparencia-perfil.sql` tem dois CHECK com lista literal: os
// ids de cor e os nomes de conquista que o `titulo` aceita. Os dois
// espelham código JavaScript, e nada no mundo faz um avisar o outro.
//
// O modo de falhar é o pior que existe: renomear uma conquista no
// `conquistas.js` não quebra NADA no desenvolvimento — a lista da tela
// sai certa, o app abre, os testes passam — e só em produção, no
// primeiro que tentar escolher o título novo, o banco recusa com uma
// violação de constraint que a tela traduz como "não foi possível
// salvar". A distância entre a causa e o sintoma é de semanas.
//
// Então o teste lê o .sql e compara. Mesmo caminho do
// `instalacao-limpa.test.js`, que também trata o SQL do repositório como
// dado a conferir, e não como texto que alguém lembra de atualizar.

const SQL = readFileSync(resolve(process.cwd(), "..", "supabase", "aparencia-perfil.sql"), "utf8");

// Os literais de um `check (... in ('a', 'b', ...))`. O `nome` identifica
// QUAL constraint, porque o arquivo tem mais de uma e uma regex solta
// pegaria a primeira que aparecesse.
function listaDoCheck(nomeDaConstraint) {
  const i = SQL.indexOf(`add constraint ${nomeDaConstraint}`);
  if (i === -1) return null;
  const trecho = SQL.slice(i, SQL.indexOf(";", i));
  const dentro = trecho.slice(trecho.indexOf("in ("));
  // `''` é o escape de apóstrofo do SQL — nenhum nome de conquista tem
  // um hoje, e o dia em que tiver este `replace` é o que evita a lista
  // sair partida ao meio.
  return [...dentro.matchAll(/'((?:[^']|'')*)'/g)].map((m) => m[1].replace(/''/g, "'"));
}

describe("a paleta de cores e o CHECK do banco", () => {
  const doSql = listaDoCheck("perfis_cor_destaque_valida");

  it("a constraint existe no arquivo", () => {
    expect(doSql, "o nome da constraint mudou — o resto deste bloco mediria o nada").toBeTruthy();
  });

  it("o banco aceita exatamente os ids da paleta", () => {
    expect([...doSql].sort()).toEqual([...IDS_DA_PALETA].sort());
  });

  it("nenhum id sobrando no SQL", () => {
    const sobrando = doSql.filter((id) => !IDS_DA_PALETA.includes(id));
    expect(sobrando, "cor no CHECK que a paleta não oferece mais").toEqual([]);
  });

  it("nenhuma cor da paleta fora do SQL", () => {
    const faltando = IDS_DA_PALETA.filter((id) => !doSql.includes(id));
    expect(faltando, "cor oferecida na tela que o banco vai recusar").toEqual([]);
  });
});

describe("o título só aceita nome de conquista", () => {
  const nomes = CONQUISTAS.map((c) => c.nome);
  const doSql = listaDoCheck("perfis_titulo_valido");

  it("a constraint existe no arquivo", () => {
    expect(doSql, "sem ela o título volta a aceitar texto livre").toBeTruthy();
  });

  it("a lista do CHECK é a de CONQUISTAS", () => {
    expect([...doSql].sort()).toEqual([...nomes].sort());
  });

  // A mensagem que este `it` dá é a razão de ele existir separado do de
  // cima: ela diz O QUE fazer, e não só que duas listas diferem.
  it("nenhuma conquista renomeada ficou para trás", () => {
    const faltando = nomes.filter((n) => !doSql.includes(n));
    expect(
      faltando,
      "conquista que o app oferece e o banco recusa — acrescente ao CHECK do aparencia-perfil.sql"
    ).toEqual([]);
  });

  // ---------- a lista aparece TRÊS vezes no arquivo ----------
  // A contagem (passo 1.1), a limpeza (1.2) e o CHECK (1.3) usam a mesma
  // lista. Se as três divergirem, a migração apaga título que o CHECK
  // aceitaria — ou deixa passar um que ele vai recusar, e o
  // `add constraint` falha no meio do arquivo.
  it("as três cópias da lista dentro do SQL são iguais", () => {
    const copias = [...SQL.matchAll(/not in \(|in \(\n/g)];
    expect(
      copias.length,
      "o arquivo deixou de ter as três listas do título"
    ).toBeGreaterThanOrEqual(2);
    for (const nome of nomes) {
      const quantas = SQL.split(`'${nome.replace(/'/g, "''")}'`).length - 1;
      expect(quantas, `"${nome}" aparece ${quantas}x no SQL; deveria aparecer 3x`).toBe(3);
    }
  });
});
