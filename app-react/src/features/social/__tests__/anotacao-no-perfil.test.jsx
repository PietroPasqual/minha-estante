import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const obrasDoAmigo = vi.hoisted(() => vi.fn(async () => []));
vi.mock("../../../services/socialService", () => ({
  // A `MaratonaCard` do perfil pergunta por ela; o dublê precisa
  // ter a mesma superfície do módulo, senão a chamada é `undefined()`.
  estatisticasDe: vi.fn(async () => null),
  obrasDoAmigo: (...a) => obrasDoAmigo(...a),
  curtidasDe: vi.fn(async () => ({})),
  alternarCurtida: vi.fn(async () => {}),
  registrarVisita: vi.fn(),
  outroLado: (a, m) => (a.de === m ? a.para : a.de),
}));
vi.mock("../../../services/colecaoService", () => ({
  // Idem, para a `ListaDestaqueCard`.
  listaPublica: vi.fn(async () => []),
  listasDoPerfil: vi.fn(async () => []),
  listaDoPerfil: vi.fn(async () => []),
}));

import { useStore } from "../../../store/useStore";
import EstanteAmigo from "../EstanteAmigo";
import PerfilAmigo from "../PerfilAmigo";

const RAIZ = join(import.meta.dirname, "..", "..", "..");

const OBRA = {
  id: "o1",
  user_id: "A",
  name: "Solo Leveling",
  chapter: 12,
  last_chapter: 179,
  status: "lendo",
  tipo: "manga",
  cover_url: null,
  favorite: false,
  rating: 9,
  tags: [],
  updated_at: "2026-01-04T12:00:00.000Z",
};

const montar = () => {
  useStore.setState({
    user: { id: "eu" },
    amigoAberto: { id: "A", nome: "Amigo A" },
    amizades: [{ de: "eu", para: "A", status: "aceita" }],
    seguindo: new Set(),
    nomes: {},
    naoLidas: [],
    fecharEstanteAmigo: vi.fn(),
    importarDoAmigo: vi.fn(),
    mostrarToast: vi.fn(),
    abrirEstanteAmigo: vi.fn(),
    abrirChat: vi.fn(),
  });
  return render(<EstanteAmigo />);
};

const montarPerfil = () => {
  useStore.setState({
    user: { id: "eu" },
    amigoPerfilAberto: { id: "A", nome: "Amigo A" },
    nomes: { A: { nome: "Amigo A" } },
    amizades: [{ de: "eu", para: "A", status: "aceita" }],
    seguindo: new Set(),
    fecharPerfilAmigo: vi.fn(),
    mostrarToast: vi.fn(),
    abrirEstanteAmigo: vi.fn(),
    abrirDenuncia: vi.fn(),
    alternarSeguir: vi.fn(),
    responderAmizade: vi.fn(),
    garantirPerfilDe: vi.fn(),
  });
  return render(<PerfilAmigo />);
};

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

// ---------- o filtro é do banco, e este teste guarda isso ----------
// A tela do amigo desenha `o.nota` sem perguntar se podia: quem decide é
// a `estante_do_perfil`, que só devolve a coluna quando
// `obras_notas.publica` é verdadeiro. Um `if` de visibilidade aqui daria
// a impressão de proteger alguma coisa — e proteção que mora no
// navegador é a que o `notas-em-tabela-propria.sql` ensinou a não
// confiar.
//
// Então o que se testa na tela é o que a tela decide: desenhar quando
// chega, e não desenhar quando não chega.
describe("a estante do amigo mostra a anotação que chegou", () => {
  it("com `nota`, o texto aparece", async () => {
    obrasDoAmigo.mockResolvedValue([{ ...OBRA, nota: "melhor arco da obra" }]);
    const { container } = montar();
    await waitFor(() => expect(container.querySelector(".card-notes-publica")).toBeTruthy());
    expect(screen.getByText("melhor arco da obra")).toBeTruthy();
  });

  it("sem `nota`, nada é desenhado — nem um bloco vazio", async () => {
    obrasDoAmigo.mockResolvedValue([OBRA]);
    const { container } = montar();
    await waitFor(() => expect(container.querySelector(".card")).toBeTruthy());
    expect(container.querySelector(".card-notes-publica")).toBeNull();
  });

  // É o que chega de uma obra não marcada, e também de um banco onde o
  // `notas-no-perfil.sql` ainda não foi rodado.
  it("nota nula não desenha", async () => {
    obrasDoAmigo.mockResolvedValue([{ ...OBRA, nota: null }]);
    const { container } = montar();
    await waitFor(() => expect(container.querySelector(".card")).toBeTruthy());
    expect(container.querySelector(".card-notes-publica")).toBeNull();
  });
});

// ---------- a mesma anotação, nas DUAS telas de dentro do app ----------
// Perfil e estante são telas separadas, e cada uma desenha as obras por
// conta própria: o perfil mostra a grade de favoritas, a estante mostra
// os cards. Publicar uma anotação e vê-la só numa das duas seria a
// pessoa ter de adivinhar em qual. As duas leem o mesmo `obrasDoAmigo`,
// e é esta dupla de testes que impede uma delas de ficar para trás.
describe("o perfil do amigo também mostra a anotação", () => {
  it("favorita com anotação marcada mostra o texto na grade", async () => {
    obrasDoAmigo.mockResolvedValue([{ ...OBRA, favorite: true, nota: "esse me pegou de jeito" }]);
    const { container } = montarPerfil();
    await waitFor(() => expect(container.querySelector(".perfil-fav-item")).toBeTruthy());
    expect(container.querySelector(".perfil-fav-nota").textContent).toBe("esse me pegou de jeito");
  });

  it("favorita sem anotação não ganha bloco vazio", async () => {
    obrasDoAmigo.mockResolvedValue([{ ...OBRA, favorite: true }]);
    const { container } = montarPerfil();
    await waitFor(() => expect(container.querySelector(".perfil-fav-item")).toBeTruthy());
    expect(container.querySelector(".perfil-fav-nota")).toBeNull();
  });
});

// ---------- a lista branca de colunas ----------
// A `estante_do_perfil` existe para responder "estas colunas destas
// obras" sem dar acesso à tabela. `resenha`, `link` e `serie` estão fora
// de propósito, e `nota` entrou com filtro. Este teste lê o SQL: se
// alguém acrescentar uma coluna sensível à função, ele reprova.
describe("o SQL que abre a anotação não abre mais nada", () => {
  const sql = readFileSync(join(RAIZ, "..", "..", "supabase", "notas-no-perfil.sql"), "utf8");

  it("a anotação só sai filtrada por `publica`", () => {
    expect(sql).toMatch(/and n\.publica/);
  });

  // No JOIN, e não num `case`: a linha não marcada simplesmente não casa,
  // e `nota` vem nula porque não há o que ler.
  it("o filtro está no join, onde a linha nem é lida", () => {
    const join_ = sql.slice(
      sql.indexOf("left join public.obras_notas"),
      sql.indexOf("where o.user_id")
    );
    expect(join_).toMatch(/and n\.publica/);
  });

  it("não acrescenta resenha, link nem serie à função", () => {
    const corpo = sql.slice(sql.indexOf("create function"), sql.indexOf("$$;"));
    expect(corpo).not.toMatch(/o\.resenha|o\.link|o\.serie/);
  });

  // A porta anônima é outra, e continua fechada: fundir as duas ligaria o
  // link público para a internet inteira (ver `estante-visivel.sql`).
  it("não toca na estante_publica, que é a porta de quem não tem conta", () => {
    expect(sql).not.toMatch(/create (or replace )?function public\.estante_publica/);
  });

  it("devolve a função fechada para o anon", () => {
    expect(sql).toMatch(/revoke execute on function %s from anon/);
  });

  // A migração de um campo de privacidade não pode mudar linha existente.
  it("a coluna nasce falsa e nenhum update publica o que já estava lá", () => {
    expect(sql).toMatch(/add column if not exists publica boolean not null default false/);
    expect(sql).not.toMatch(/update public\.obras_notas\s+set\s+publica\s*=\s*true/i);
  });
});
