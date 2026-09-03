import { describe, it, expect, beforeEach } from "vitest";
import { filaAdd, filaConta, filaLer, filaLimpar, filaTamanho } from "./fila";
import { escreverJson, lerJson } from "./armazenamento";

// ---------- a gaveta de quem apagou a conta ----------
// O passo 6 do `supabase/EXCLUSAO-DE-CONTA.md` manda descartar a fila
// ANTES de chamar a função que apaga: se ela esvaziar depois, tenta
// gravar em nome de um usuário que já não existe.
//
// O `filaLimpar()` sem argumento não serve para isso com segurança. Ele
// depende do `conta`, que é estado de módulo posto pelo `setUser` — e no
// fluxo da exclusão a sessão termina no passo 10. Qualquer coisa que
// zere a conta antes (token que não renova, logout de outra aba, uma
// reordenação futura dos passos) transforma a chamada em no-op
// silencioso, e a gaveta fica no aparelho para sempre.
//
// Estes testes guardam as duas metades: o comportamento antigo continua
// igual, e o novo não depende de quem está logado.
const A = "conta-a";
const B = "conta-b";

const umaEscrita = (nome) => ({ tipo: "obra:criar", dados: { name: nome } });

beforeEach(() => {
  localStorage.clear();
  filaConta(null);
});

describe("sem argumento, nada mudou", () => {
  it("esvazia a gaveta da conta ativa", () => {
    filaConta(A);
    filaAdd(umaEscrita("uma"));
    expect(filaTamanho()).toBe(1);
    filaLimpar();
    expect(filaTamanho()).toBe(0);
  });

  it("e não encosta na gaveta de outra conta", () => {
    filaConta(B);
    filaAdd(umaEscrita("de B"));
    filaConta(A);
    filaAdd(umaEscrita("de A"));

    filaLimpar(); // A saiu com segurança

    expect(filaLer()).toEqual([]);
    filaConta(B);
    expect(filaTamanho(), "a gaveta de B foi levada junto").toBe(1);
  });

  it("sem conta ativa, não faz nada e diz que não fez", () => {
    expect(filaLimpar()).toBe(false);
  });
});

describe("com a conta nomeada, some a dependência de quem está logado", () => {
  // O caso que motivou tudo: a sessão já caiu, e a fila de quem está
  // apagando a conta precisa sumir mesmo assim.
  it("limpa a gaveta de uma conta que NÃO é a ativa", () => {
    filaConta(A);
    filaAdd(umaEscrita("de A"));
    filaConta(null); // a sessão terminou antes da hora

    expect(filaLimpar(A), "a gaveta existia e não foi limpa").toBe(true);

    filaConta(A);
    expect(filaLer(), "as escritas de uma conta apagada sobreviveram").toEqual([]);
  });

  it("nomear uma conta não derruba a gaveta das outras", () => {
    filaConta(B);
    filaAdd(umaEscrita("de B"));
    filaConta(A);
    filaAdd(umaEscrita("de A"));

    filaLimpar(A);

    filaConta(B);
    expect(filaTamanho()).toBe(1);
  });

  // ---------- o caso que os outros testes não separavam ----------
  // Com a conta ativa sendo a MESMA que a nomeada, apagar "a ativa" e
  // apagar "a nomeada" dão no mesmo — e uma implementação que ignorasse
  // o argumento passaria. A mutação mostrou isso: trocar
  // `chaveDe(alvo)` por `chaveDe(conta || alvo)` não derrubava nada.
  //
  // Aqui as duas são diferentes e as duas têm gaveta, então só a
  // implementação certa sobrevive.
  it("com OUTRA conta logada, limpa a nomeada e não a ativa", () => {
    filaConta(A);
    filaAdd(umaEscrita("de A"));
    filaConta(B);
    filaAdd(umaEscrita("de B"));
    // B está logado; quem está sendo apagado é A.

    expect(filaLimpar(A)).toBe(true);

    expect(filaTamanho(), "apagou a gaveta de quem está logado").toBe(1);
    filaConta(A);
    expect(filaLer(), "a gaveta nomeada sobreviveu").toEqual([]);
  });

  it("gaveta que não existe devolve false, sem estourar", () => {
    expect(filaLimpar("ninguem")).toBe(false);
  });

  // ---------- a chave antiga não é assunto daqui ----------
  // `sync:fila`, de antes das gavetas por conta, é absorvida pelo
  // `adotarFilaAntiga` na primeira leitura da fila da conta ativa — e
  // removida ali. Cheguei a escrever um ramo no `filaLimpar` para ela;
  // era código morto, e a mutação provou: tirar o ramo não derrubava
  // teste nenhum. Este teste guarda a razão de não haver ramo.
  it("a fila sem dono é absorvida pela adoção, antes de qualquer limpeza", () => {
    escreverJson("sync:fila", [umaEscrita("de antes das gavetas")]);
    filaConta(A);

    expect(filaLer(), "a adoção não trouxe a fila antiga").toHaveLength(1);
    expect(lerJson("sync:fila", null), "a adoção deixou a chave antiga para trás").toBeNull();
  });
});
