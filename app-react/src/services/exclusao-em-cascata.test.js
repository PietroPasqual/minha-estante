import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// ---------- o plano de exclusão depende destes fatos ----------
// `supabase/EXCLUSAO-DE-CONTA.md` afirma que apagar o usuário do Auth
// leva junto quase tudo, e lista o que NÃO vai. Essa afirmação vem das
// chaves estrangeiras — e uma coluna de dono nova que não cascateie
// transforma o plano em mentira sem ninguém notar: a conta é apagada e a
// linha fica órfã, apontando para um usuário que não existe mais.
//
// Este teste é o que faz esse esquecimento virar CI vermelho.

const SQL = join(import.meta.dirname, "..", "..", "..", "supabase");
const esquema = readFileSync(join(SQL, "esquema-atual.sql"), "utf8");
const plano = readFileSync(join(SQL, "EXCLUSAO-DE-CONTA.md"), "utf8");

/** Toda `create table if not exists public.X ( ... )` e suas colunas. */
function tabelas() {
  const achadas = {};
  for (const m of esquema.matchAll(/create table if not exists public\.(\w+) \(([\s\S]*?)\n\);/g)) {
    achadas[m[1]] = [...m[2].matchAll(/^\s{2}(\w+)\s/gm)].map((c) => c[1]);
  }
  return achadas;
}

/** As colunas que apontam para `auth.users` com CASCADE. */
function cascatas() {
  const por = {};
  for (const m of esquema.matchAll(
    /alter table public\.(\w+)\s*\n\s*add constraint \w+ FOREIGN KEY \((\w+)\) REFERENCES auth\.users\(id\) ON DELETE CASCADE/g
  )) {
    (por[m[1]] ||= []).push(m[2]);
  }
  return por;
}

// Colunas que identificam o dono de uma linha.
const DE_DONO = ["user_id", "dono", "de", "para", "seguidor", "seguido", "denunciante_id"];

// As exceções que o plano DECLARA, com o motivo escrito lá.
const DECLARADAS = {
  // catálogo compartilhado e telemetria: não são de ninguém
  midias: "sem dono",
  buscas: "sem dono",
  erros: "sem dono",
  // `compartilhada_de` é SET NULL de propósito: a obra que um amigo
  // copiou fica com ele, perdendo só a atribuição.
  obras: "compartilhada_de é SET NULL",
};

const asTabelas = tabelas();
const asCascatas = cascatas();

describe("o que o banco apaga sozinho", () => {
  it("a leitura do esquema está funcionando", () => {
    expect(Object.keys(asTabelas).length).toBeGreaterThan(15);
    expect(Object.keys(asCascatas).length).toBeGreaterThan(10);
  });

  const comDono = Object.entries(asTabelas)
    .map(([tabela, colunas]) => [tabela, colunas.filter((c) => DE_DONO.includes(c))])
    .filter(([tabela, colunas]) => colunas.length && !DECLARADAS[tabela]);

  it.each(comDono)("%s cascateia por todas as colunas de dono", (tabela, colunas) => {
    for (const coluna of colunas) {
      expect(
        asCascatas[tabela] || [],
        `${tabela}.${coluna} aponta para uma pessoa e NÃO cascateia — apagar a conta deixaria a linha órfã. Se for de propósito, declare no EXCLUSAO-DE-CONTA.md.`
      ).toContain(coluna);
    }
  });

  // Amizade, seguir e conversa têm dois lados: cascatear só por um
  // deixaria a linha viva apontando para um usuário que sumiu.
  it.each([
    ["amizades", ["de", "para"]],
    ["seguidores", ["seguidor", "seguido"]],
    ["mensagens", ["de", "para"]],
  ])("%s cascateia pelos dois lados", (tabela, lados) => {
    expect(asCascatas[tabela].sort()).toEqual(lados.sort());
  });

  // A obra que um amigo copiou não pode sumir da estante DELE porque
  // outra pessoa saiu.
  it("obras.compartilhada_de é SET NULL, e não CASCADE", () => {
    expect(esquema).toMatch(
      /obras_compartilhada_de_fkey FOREIGN KEY \(compartilhada_de\) REFERENCES auth\.users\(id\) ON DELETE SET NULL/
    );
  });
});

describe("o que o plano diz que NÃO some sozinho", () => {
  const denuncias = readFileSync(join(SQL, "denuncias.sql"), "utf8");

  // O plano trata isto como decisão, e não como esquecimento. Se um dia
  // a FK for criada, o plano precisa mudar junto.
  it("denuncias continua sem chave estrangeira para auth.users", () => {
    expect(denuncias).not.toMatch(/denunciante_id[\s\S]{0,120}references\s+auth\.users/i);
    expect(plano).toMatch(/denuncias.*não tem chave estrangeira/is);
  });

  // Storage não tem relação com o banco: é o passo manual da função.
  it("o plano trata os arquivos do Storage como passo próprio", () => {
    expect(plano).toMatch(/avatars\/<user_id>/);
    expect(plano).toMatch(/capas\/<user_id>/);
  });

  it("e a fila offline entra antes da chamada", () => {
    expect(plano).toMatch(/sync:fila:<user_id>/);
    expect(plano).toMatch(/filaLimpar/);
  });
});

describe("o plano cobre o que o Bloco 5.3 pede", () => {
  it.each([
    ["reautenticação", /reautentica/i],
    ["confirmação explícita", /confirmação explícita/i],
    ["fila offline", /fila offline/i],
    ["arquivos do Storage", /Arquivos do Storage/i],
    ["exclusão do Auth", /usuário do Auth/i],
    ["relatório do que será apagado", /Serão apagados/],
    ["falhas parciais", /Falhas parciais/i],
    [
      "backend autorizado, sem chave no navegador",
      /service-role key.*não pode existir no JavaScript/is,
    ],
  ])("%s", (_nome, padrao) => {
    expect(plano).toMatch(padrao);
  });
});
