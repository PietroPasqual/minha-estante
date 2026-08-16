// @vitest-environment node
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// ---------- as duas travas que ninguém abre ----------
// O Dependabot e o `npm audit` moram em arquivos que só se olha quando
// alguma coisa já deu errado — e é justamente aí que eles precisavam ter
// estado ligados. Os dois são fáceis de desligar sem querer no meio de
// outra mudança: um `continue-on-error` para "destravar o CI" resolve a
// tarde de hoje e apaga a trava para sempre.
//
// Este teste não procura vulnerabilidade nenhuma. Ele confere se a
// procura continua acontecendo.

const raiz = resolve(import.meta.dirname, "../../..");
const ler = (caminho) => readFileSync(resolve(raiz, caminho), "utf8");

const dependabot = ler(".github/dependabot.yml");
const ci = ler(".github/workflows/ci.yml");

describe("o Dependabot", () => {
  it("olha o npm do app, e não a raiz — que não tem package.json", () => {
    expect(dependabot).toMatch(/package-ecosystem:\s*npm/);
    expect(dependabot).toMatch(/directory:\s*\/app-react/);
  });

  it("passa toda semana", () => {
    expect(dependabot).toMatch(/interval:\s*weekly/);
  });

  // Sem agrupar, uma semana comum abre seis PRs de correção em
  // dependência de build — e o que vira ruído ninguém olha, inclusive o
  // PR que importava.
  it("junta as correções de patch num PR só", () => {
    expect(dependabot).toMatch(/groups:/);
    expect(dependabot).toMatch(/update-types:\s*\n\s*-\s*patch/);
  });

  // Agrupar `minor` e `major` junto esconderia a atualização que pode
  // quebrar dentro de um PR de rotina.
  it("e não junta o que pode quebrar", () => {
    expect(dependabot).not.toMatch(/-\s*(minor|major)\s*$/m);
  });
});

describe("o `npm audit` do CI", () => {
  it("roda, e no nível alto", () => {
    expect(ci).toMatch(/npm audit .*--audit-level=high/);
  });

  // O passo que não derruba o CI é decoração: ele acusa no log, ninguém
  // lê o log verde, e a vulnerabilidade entra igual.
  it("derruba o CI, em vez de só avisar", () => {
    const passo = ci.slice(ci.indexOf("Vulnerabilidades conhecidas"), ci.indexOf("- name: Lint"));
    expect(passo).not.toContain("continue-on-error");
    expect(passo).not.toContain("|| true");
  });

  // `--omit=dev` é o que faz a trava significar alguma coisa hoje: o que
  // ela cobre é o que a pessoa baixa. Se alguém tirar o `--omit=dev` sem
  // subir o Vite, o CI fica vermelho para sempre por uma falha do
  // servidor de desenvolvimento — e a resposta a isso costuma ser apagar
  // o passo inteiro.
  it("mede o que vai para o navegador, e o comentário explica por quê", () => {
    expect(ci).toMatch(/npm audit --omit=dev/);
    expect(ci).toMatch(/GHSA-67mh-4wv8-2f99/);
  });
});
