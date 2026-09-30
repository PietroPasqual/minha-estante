import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("../../../services/socialService", () => ({
  estatisticasDe: vi.fn(async () => null),
  outroLado: (a, m) => (a.de === m ? a.para : a.de),
  listarAmizades: vi.fn(async () => []),
  listarGrupos: vi.fn(async () => ({ grupos: [], membros: {} })),
  nomesDe: vi.fn(async () => ({})),
  totalVisitas: vi.fn(async () => 0),
  registrarVisita: vi.fn(),
}));

import { useStore } from "../../../store/useStore";
import Perfil from "../Perfil";
import { OCULTOS } from "../modulos";

// ---------- Etapa 8: a ordem chega à TELA ----------
// O `modulos.test.js` prova a conta; este prova que ela vira desenho.
// São coisas diferentes, e já houve etapa neste projeto em que a conta
// estava certa e a tela não a usava.

const obra = (p = {}) => ({
  id: "o1",
  name: "Solo Leveling",
  chapter: 12,
  status: "lendo",
  favorite: true,
  tags: [],
  cover_url: null,
  rating: 9,
  tipo: "manga",
  updated_at: "2026-01-04T12:00:00.000Z",
  created_at: "2026-01-01T12:00:00.000Z",
  ...p,
});

const montar = (ordem_modulos) => {
  useStore.setState({
    user: {
      id: "u1",
      created_at: "2020-01-01T00:00:00.000Z",
      last_sign_in_at: "2026-01-01T00:00:00.000Z",
      user_metadata: { display_name: "Pietro" },
    },
    perfil: { user_id: "u1", username: "pietro", bio: "", ordem_modulos },
    obras: [obra(), obra({ id: "o2", name: "Vagabond" })],
    amizades: [],
    nomes: {},
    abaPerfil: "perfil",
    aparencias: {},
  });
  return render(<Perfil />);
};

// A ordem em que os blocos da zona "Acervo" aparecem, lida pelo
// `data-modulo` e não pelo texto do cabeçalho: cabeçalho é prosa, muda
// por motivo de redação, e faria um teste de ORDEM quebrar numa troca de
// palavra.
//
// Nem todo bloco do catálogo desenha sempre (o "Lista em destaque" some
// sem lista escolhida, o "Depoimentos" é da Etapa 10), então o que este
// helper devolve é o que está NA TELA — e é justamente sobre isso que os
// testes falam.
const naTela = (container) =>
  [...container.querySelectorAll(".perfil-zona-corpo [data-modulo]")].map((e) => e.dataset.modulo);

afterEach(cleanup);

describe("sem ordem salva", () => {
  it("desenha na ordem do catálogo", () => {
    const { container } = montar(null);
    const ids = naTela(container);
    expect(ids.indexOf("stats-anime")).toBeLessThan(ids.indexOf("stats-manga"));
    expect(ids.indexOf("stats-manga")).toBeLessThan(ids.indexOf("diario"));
  });
});

describe("com ordem salva", () => {
  it("a ordem escolhida é a ordem da tela", () => {
    const { container } = montar(["diario", "stats-manga", "stats-anime"]);
    expect(naTela(container).slice(0, 3)).toEqual(["diario", "stats-manga", "stats-anime"]);
  });

  it("o que a pessoa não posicionou continua aparecendo, depois", () => {
    const { container } = montar(["diario"]);
    const ids = naTela(container);
    expect(ids[0]).toBe("diario");
    expect(ids).toContain("stats-anime");
    expect(ids).toContain("favoritos");
  });

  // Vem de um banco à frente do app, ou de alguém escrevendo direto na
  // API. Não pode derrubar a tela nem engolir os outros blocos.
  it("id desconhecido não quebra nem some com o resto", () => {
    const { container } = montar(["modulo-do-futuro", "diario"]);
    const ids = naTela(container);
    expect(ids[0]).toBe("diario");
    expect(ids).toContain("stats-anime");
  });

  it("id da outra família não atravessa a fronteira", () => {
    // "streak" é de identidade: pedir que ele lidere o acervo não o move
    // para lá.
    const { container } = montar(["streak", "diario"]);
    expect(naTela(container)[0]).toBe("diario");
    expect(naTela(container)).not.toContain("streak");
  });
});

describe("esconder", () => {
  it("o que está depois do marcador não é desenhado", () => {
    const { container } = montar(["diario", OCULTOS, "stats-anime", "stats-manga"]);
    const ids = naTela(container);
    expect(ids).not.toContain("stats-anime");
    expect(ids).not.toContain("stats-manga");
    expect(ids[0]).toBe("diario");
  });

  // ---------- a zona vazia não deixa um cabeçalho órfão ----------
  // Um "Acervo" sozinho, seguido de nada, é a tela anunciando uma seção
  // que não existe.
  it("escondendo o acervo inteiro, o cabeçalho da zona some junto", () => {
    const todosDoAcervo = [
      "stats-anime",
      "stats-manga",
      "diario",
      "favoritos",
      "amigos",
      "maratona",
      "lista-destaque",
      "depoimentos",
    ];
    const { container } = montar([OCULTOS, ...todosDoAcervo]);
    expect(container.querySelector(".perfil-zona")).toBeNull();
    expect(container.textContent).not.toContain("Acervo");
    // E o Hero continua lá: esconder módulos não esconde a pessoa.
    expect(container.textContent).toContain("Pietro");
  });

  // ---------- a que quase nasceu errada ----------
  // Depois do marcador tudo está escondido. Um módulo NOVO acrescentado
  // "no fim do array" nasceria desligado justamente para quem mais mexeu
  // na personalização.
  it("quem salvou a ordem antes de um módulo existir continua vendo esse módulo", () => {
    // Ordem salva numa versão em que só havia "diario", e com o
    // "stats-anime" desligado de propósito.
    const { container } = montar(["diario", OCULTOS, "stats-anime"]);
    const ids = naTela(container);
    expect(ids).not.toContain("stats-anime"); // esse ela desligou
    expect(ids).toContain("stats-manga"); // esse ela nunca viu
    expect(ids).toContain("favoritos");
  });
});
