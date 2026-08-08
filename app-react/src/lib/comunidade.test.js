import { describe, it, expect } from "vitest";
import { seloDaComunidade } from "./comunidade";

describe("o selo da nota da comunidade", () => {
  it("mostra a média e quanta gente", () => {
    expect(seloDaComunidade({ media: 7.4, n: 12 }).texto).toBe("★ 7.4 · 12");
  });

  // Mesma regra do resto do app (`fmtChap`): 8.0 é "8", não "8.0". O
  // banco arredonda para uma casa e devolve o zero à direita.
  it("nota redonda não mostra a casa decimal", () => {
    expect(seloDaComunidade({ media: 8.0, n: 3 }).texto).toBe("★ 8 · 3");
  });

  it("sem nota, sem selo", () => {
    expect(seloDaComunidade(null)).toBe(null);
    expect(seloDaComunidade(undefined)).toBe(null);
  });

  // O `Number()` do serviço devolve NaN para qualquer coisa que não seja
  // número. Sem esta porta o card desenharia "★ NaN · 12".
  it("média que não é número não vira selo", () => {
    expect(seloDaComunidade({ media: NaN, n: 12 })).toBe(null);
    expect(seloDaComunidade({ media: null, n: 12 })).toBe(null);
    expect(seloDaComunidade({ media: 7.4, n: NaN })).toBe(null);
  });

  // Zero não é nota zero, é "não avaliei" — a mesma regra que o SQL
  // aplica no `where` e que lib/estatisticas.js aplica no app inteiro.
  // Se uma média zero chegasse mesmo assim, ela não é informação.
  it("média zero não vira selo", () => {
    expect(seloDaComunidade({ media: 0, n: 5 })).toBe(null);
  });

  // ---------- o mínimo NÃO se repete aqui ----------
  // Ele mora no `having count(*) >= 3` da função `security definer`, e o
  // cliente não tem como pedir menos. Este teste existe para IMPEDIR que
  // alguém "conserte" isso acrescentando um `n >= 3` neste arquivo: a
  // segunda cópia da regra é onde as duas começam a divergir, e o
  // sintoma seria o app escondendo linhas que o banco resolveu mandar.
  it("uma linha que chegou é uma linha que passou pelo mínimo", () => {
    expect(seloDaComunidade({ media: 9, n: 1 })).not.toBe(null);
    expect(seloDaComunidade({ media: 9, n: 2 }).texto).toBe("★ 9 · 2");
  });

  // O `title` é dica de mouse: não existe no celular e o leitor de tela
  // não garante que vai ler. Por isso o mesmo texto vai no `aria-label`,
  // e é o único lugar onde a diferença entre os dois ★ do card está
  // escrita com todas as letras.
  it("a descrição diz de quem é a nota", () => {
    const selo = seloDaComunidade({ media: 7.4, n: 12 });
    expect(selo.descricao).toMatch(/12 usuários do Estanty/);
    expect(selo.descricao).toMatch(/7\.4 de 10/);
  });

  it("uma pessoa só não vira 'usuários'", () => {
    expect(seloDaComunidade({ media: 9, n: 1 }).descricao).toMatch(/1 usuário do Estanty/);
  });
});
