import { describe, it, expect, vi, beforeEach } from "vitest";

const select = vi.fn(() => ({
  eq: () => ({ order: () => Promise.resolve({ data: [], error: null }) }),
  in: () => Promise.resolve({ data: [], error: null }),
}));

// A `estante_do_perfil` só existe depois de alguém rodar o
// supabase/estante-visivel.sql no painel. Aqui ela responde "não
// existe" de propósito: o que este arquivo cobre é o CAMINHO DE
// RECUO — a leitura direta da tabela, que continua sendo o que roda
// num banco onde o SQL ainda não passou, e que por isso continua
// tendo de ser enxuta.
const { rpc } = vi.hoisted(() => ({
  rpc: vi.fn(() =>
    Promise.resolve({
      data: null,
      error: { code: "PGRST202", message: "Could not find the function estante_do_perfil" },
    })
  ),
}));
vi.mock("../lib/supabase", () => ({ sb: { from: () => ({ select }), rpc } }));

import { obrasDoAmigo, obrasDeVarios, estantesDe } from "./socialService";

// O que a interface não mostra também não deve descer para o navegador.
// `notes` é a anotação privada de cada obra: com select("*") ela viajava
// junto para a tela do amigo, invisível na página e a um F12 de distância.
describe("estante de amigo não traz campo privado", () => {
  beforeEach(() => select.mockClear());

  const colunasPedidas = () => select.mock.calls[0][0].split(",").map((c) => c.trim());

  it("pede colunas nomeadas, nunca *", async () => {
    await obrasDoAmigo("u2");
    expect(select.mock.calls[0][0]).not.toBe("*");
  });

  it("não pede a anotação privada", async () => {
    await obrasDoAmigo("u2");
    expect(colunasPedidas()).not.toContain("notes");
  });

  it("traz o que as telas de amigo desenham", async () => {
    await obrasDoAmigo("u2");
    const pedidas = colunasPedidas();
    // capa, nota e favorito aparecem no perfil; tags decidem o arquivado
    ["id", "name", "chapter", "status", "tipo", "cover_url", "favorite", "rating", "tags"].forEach(
      (c) => expect(pedidas).toContain(c)
    );
  });

  it("trilha e ranking também são enxutos", async () => {
    await obrasDeVarios(["u2"]);
    expect(select.mock.calls[0][0]).not.toContain("notes");
    select.mockClear();
    await estantesDe(["u2"]);
    expect(select.mock.calls[0][0]).not.toContain("notes");
  });
});
