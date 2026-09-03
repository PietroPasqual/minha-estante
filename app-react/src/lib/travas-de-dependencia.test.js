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

  // ---------- o que este arquivo acreditava, e a medição desmentiu ----------
  // Aqui havia um teste chamado "e não junta o que pode quebrar", que
  // guardava a ideia de que `minor` e `major` deviam chegar um a um,
  // cada um com o próprio CI. Em 03/09/2026 os três PRs que essa ideia
  // produziu (#179, #181, #182) estavam parados há 18 dias, e o motivo
  // não era o CI ter reprovado: `npm ci` NÃO INSTALAVA nenhum deles.
  //
  // Cada um era metade de um par acoplado. `react` sem `react-dom`,
  // `@vitest/coverage-v8` sem `vitest`, `@eslint/js` sem `eslint` — o
  // ERESOLVE acontece antes do primeiro teste, então o CI nem chega a
  // ter opinião. Para dependência acoplada, "chegar sozinho" é "chegar
  // quebrado".
  //
  // A asserção original continua aqui embaixo, e continua valendo: nada
  // declara `minor`/`major` em `update-types`, o que manteria uma
  // atualização arriscada escondida dentro do PR de rotina. O que mudou
  // é o outro lado — os pares agora têm grupo próprio, sem filtro de
  // tipo, para atravessarem juntos.
  it("e não esconde o que pode quebrar dentro do PR de rotina", () => {
    expect(dependabot).not.toMatch(/-\s*(minor|major)\s*$/m);
  });
});

// ---------- os pares que não sobrevivem separados ----------
// O acoplamento não é julgamento sobre semver: está escrito nos
// `peerDependencies` dos pacotes instalados, conferido em 03/09/2026.
// Se um dia um deles afrouxar, este bloco vira trabalho inútil e pode
// sair — mas sair por decisão, e não por alguém ter reordenado o YAML.
describe("os grupos do Dependabot", () => {
  // Um fatiador pequeno, em vez de uma dependência de YAML só para o
  // teste: os grupos são o único lugar do arquivo com esta forma, e a
  // indentação é regular.
  const blocoDeGrupos = (() => {
    const linhas = dependabot.split("\n");
    const i = linhas.findIndex((l) => /^\s*groups:\s*$/.test(l));
    if (i < 0) return {};
    const recuo = linhas[i].search(/\S/);
    const dentro = [];
    for (let j = i + 1; j < linhas.length; j++) {
      const l = linhas[j];
      if (l.trim() === "" || l.trim().startsWith("#")) continue;
      if (l.search(/\S/) <= recuo) break;
      dentro.push(l);
    }
    const recuoDoNome = Math.min(...dentro.map((l) => l.search(/\S/)));
    const grupos = {};
    let atual = null;
    for (const l of dentro) {
      const nome = l.search(/\S/) === recuoDoNome && l.trim().match(/^([\w-]+):$/);
      if (nome) {
        atual = nome[1];
        grupos[atual] = [];
      } else if (atual) {
        grupos[atual].push(l.trim());
      }
    }
    return grupos;
  })();

  // O que cada grupo lista de fato, sem as chaves `patterns:` etc.
  const padroes = (grupo, chave) => {
    const linhas = blocoDeGrupos[grupo] ?? [];
    const i = linhas.indexOf(`${chave}:`);
    if (i < 0) return [];
    const fora = [];
    for (let j = i + 1; j < linhas.length; j++) {
      if (!linhas[j].startsWith("- ")) break;
      fora.push(linhas[j].slice(2).replace(/^"|"$/g, ""));
    }
    return fora;
  };

  // `react-dom` declara `react` na versão exata dele. Um sobe, o outro
  // sobe: foi o #182.
  it("react e react-dom sobem juntos", () => {
    expect(padroes("react", "patterns")).toEqual(expect.arrayContaining(["react", "react-dom"]));
  });

  // Este é o que eu quase errei. Agrupar só `eslint` + `@eslint/js`
  // pareceria suficiente e trocaria um ERESOLVE por outro: o
  // `eslint-plugin-react` instalado aceita `eslint` até `^9.7`, e o
  // `eslint-plugin-jsx-a11y` até `^9`. Sem os plugins no grupo, o
  // eslint 10 quebra do mesmo jeito.
  it("o grupo do lint leva os plugins, e não só o par óbvio", () => {
    expect(padroes("lint", "patterns")).toEqual(
      expect.arrayContaining(["eslint", "@eslint/*", "eslint-plugin-*"])
    );
  });

  // `@vitest/coverage-v8` fixa `vitest` na versão EXATA — o par mais
  // rígido da lista. Foi o #181.
  it("vitest anda com os pacotes @vitest/*", () => {
    expect(padroes("vitest", "patterns")).toEqual(expect.arrayContaining(["vitest", "@vitest/*"]));
  });

  // `@vitejs/plugin-react` 4.x aceita `vite` até `^7`; o vite está em 8.
  it("vite anda com os plugins @vitejs/*", () => {
    expect(padroes("vite", "patterns")).toEqual(expect.arrayContaining(["vite", "@vitejs/*"]));
  });

  // A regra do Dependabot é "vale o primeiro grupo que casar", e o
  // `correcoes` casa com `*`. Depender da ordem das linhas deixaria o
  // arquivo certo hoje e frágil na próxima edição: excluir explicitamente
  // é o que faz a correção sobreviver a um reordenamento.
  it("o grupo de patch não engole nenhum dos pares, mesmo se alguém reordenar", () => {
    const excluidos = padroes("correcoes", "exclude-patterns");
    const dosPares = ["react", "lint", "vitest", "vite"].flatMap((g) => padroes(g, "patterns"));

    // Sem esta linha o teste passa VAZIO: num arquivo sem os grupos, o
    // `flatMap` devolve lista vazia e o laço abaixo não roda uma vez.
    // Foi exatamente o que aconteceu na primeira versão dele.
    expect(dosPares.length, "os grupos dos pares sumiram do arquivo").toBeGreaterThan(0);

    for (const padrao of dosPares) {
      expect(excluidos, `${padrao} podia cair no grupo de patch`).toContain(padrao);
    }
  });

  // Em 03/09/2026 havia exatamente cinco PRs do Dependabot abertos — o
  // teto de então, cravado — e as metades que faltavam nunca chegaram a
  // ser abertas. Um teto batido não avisa: ele só deixa de abrir.
  //
  // Sendo honesto sobre o que este teste é: ele NÃO reproduz o defeito.
  // No arquivo antigo havia um grupo só, então `5 >= 1` passava e ele
  // teria ficado verde o tempo todo. Ele é piso para o futuro — impede
  // que alguém abaixe o teto abaixo do número de grupos e recrie o
  // estrangulamento silencioso. Quem reproduz o defeito são os quatro
  // testes de par acima.
  it("o teto de PRs comporta um grupo de cada, mais os avulsos", () => {
    const teto = Number(dependabot.match(/open-pull-requests-limit:\s*(\d+)/)?.[1]);
    const grupos = Object.keys(blocoDeGrupos).length;
    expect(teto).toBeGreaterThanOrEqual(grupos);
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
