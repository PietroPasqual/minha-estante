import { beforeEach, describe, expect, it, vi } from "vitest";

const from = vi.hoisted(() => vi.fn());
vi.mock("../../lib/supabase", () => ({ sb: { from } }));

import { marcarTodasAsNotas, ColunaPublicaAusente } from "../estanteService";

// ---------- o botão que mexe em tudo de uma vez ----------
// Ele decide sobre texto que a pessoa escreveu achando que ninguém leria.
// O que estes testes guardam é o ALCANCE: nunca mais largo do que a
// conta de quem clicou, e nunca criando anotação que não existia.

let chamada;

const montar = ({ erro = null, linhas = [] } = {}) => {
  chamada = null;
  from.mockImplementation((tabela) => ({
    update: (campos) => {
      chamada = { tabela, campos, filtros: {} };
      const q = {
        eq: (coluna, valor) => {
          chamada.filtros[coluna] = valor;
          return q;
        },
        select: async () => ({ data: erro ? null : linhas, error: erro }),
      };
      return q;
    },
  }));
};

beforeEach(() => from.mockReset());

describe("marcar todas as anotações", () => {
  it("escreve só na tabela das anotações", async () => {
    montar({ linhas: [{ obra_id: "o1" }] });
    await marcarTodasAsNotas("u1", true);
    expect(chamada.tabela).toBe("obras_notas");
    expect(chamada.campos).toEqual({ publica: true });
  });

  // O recorte por dono é o que impede o botão de alcançar a estante de
  // outra pessoa. A RLS também recusaria, mas uma requisição que TENTA
  // já é um defeito.
  it("o alcance é a conta de quem clicou, e nada além", async () => {
    montar({ linhas: [] });
    await marcarTodasAsNotas("u1", true);
    expect(chamada.filtros.user_id).toBe("u1");
  });

  // Sem isto, "esconder todas" com nada publicado gastaria uma escrita
  // por linha e mexeria no `updated_at` de anotações intocadas.
  it("só toca no que está no outro estado", async () => {
    montar({ linhas: [] });
    await marcarTodasAsNotas("u1", true);
    expect(chamada.filtros.publica).toBe(false);

    montar({ linhas: [] });
    await marcarTodasAsNotas("u1", false);
    expect(chamada.filtros.publica).toBe(true);
  });

  it("devolve quantas mudaram, para o aviso poder dizer um número", async () => {
    montar({ linhas: [{ obra_id: "o1" }, { obra_id: "o2" }, { obra_id: "o3" }] });
    expect(await marcarTodasAsNotas("u1", true)).toBe(3);
  });

  it("nada para mudar devolve zero, sem erro", async () => {
    montar({ linhas: [] });
    expect(await marcarTodasAsNotas("u1", false)).toBe(0);
  });

  // `update` não cria linha: obra sem anotação continua sem. Publicar o
  // vazio não significaria nada — e criaria linha para ninguém ler.
  it("é update, e não upsert: não inventa anotação", async () => {
    montar({ linhas: [] });
    await marcarTodasAsNotas("u1", true);
    expect(chamada).toBeTruthy();
    // se fosse upsert, `update` nunca teria sido chamado
    expect(chamada.campos).toEqual({ publica: true });
  });
});

// ---------- o banco sem o SQL rodado ----------
// Aqui NÃO dá para degradar em silêncio como na leitura: o botão promete
// uma mudança de privacidade. Dizer "0 mudaram" seria uma mentira
// tranquilizadora — a pessoa acharia que não tinha nada a publicar.
describe("antes do notas-no-perfil.sql", () => {
  it("o erro tem nome próprio, para a tela poder explicar a saída", async () => {
    montar({ erro: { code: "42703", message: 'column "publica" does not exist' } });
    await expect(marcarTodasAsNotas("u1", true)).rejects.toBeInstanceOf(ColunaPublicaAusente);
  });

  it("outro erro do banco sobe como veio, sem virar o da coluna", async () => {
    montar({ erro: { code: "42501", message: "denied" } });
    const erro = await marcarTodasAsNotas("u1", true).catch((e) => e);
    expect(erro).not.toBeInstanceOf(ColunaPublicaAusente);
    expect(erro.code).toBe("42501");
  });
});
