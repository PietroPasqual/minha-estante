import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("../services/socialService", () => ({
  registrarVisita: vi.fn(async () => {}),
}));
vi.mock("../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));

import { useStore } from "./useStore";
import { filtrarObras } from "../lib/filtros";
import { TAG_ARQUIVO } from "../lib/arquivo";
import { VIEWS } from "./uiSlice";

const obra = (id, name, extra = {}) => ({
  id,
  name,
  chapter: 1,
  status: "lendo",
  tipo: "manga",
  updated_at: "2026-01-01",
  ...extra,
});

const ALVO = obra("1", "Vagabond", { status: "pausado", tipo: "livro", tags: ["clássico"] });
const ARQUIVADA = obra("2", "Bleach", { tags: [TAG_ARQUIVO] });
const ESTANTE = [ALVO, ARQUIVADA, obra("3", "Berserk")];

// A pergunta que importa não é "quais campos mudaram", é "a obra APARECE
// na tela depois disso?". Então o teste roda o filtro de verdade sobre o
// estado que sobrou, que é exatamente o que a estante desenha.
const naTela = () => {
  const s = useStore.getState();
  return filtrarObras(s.obras, {
    aba: s.aba,
    busca: s.busca,
    tipo: s.filtroTipo,
    tags: s.tagsAtivas,
    modoTag: s.modoTag,
    notaMin: s.notaMin,
    ordem: s.ordem,
    mostrarArquivadas: s.mostrarArquivadas,
  }).map((o) => o.id);
};

// Tudo que pode esconder uma obra, ligado ao mesmo tempo — e todos
// escondendo a obra que vamos procurar.
const tudoEscondendo = (p = {}) =>
  useStore.setState({
    obras: ESTANTE,
    secao: "social",
    aba: "lendo", // ALVO está "pausado"
    busca: "berserk",
    filtroTipo: "manga", // ALVO é "livro"
    tagsAtivas: ["shounen"], // ALVO não tem
    notaMin: 4, // ALVO não tem nota
    modoTag: "e",
    ordem: "recent",
    pastaAberta: "Coleção qualquer",
    mostrarArquivadas: false,
    paletaAberta: true,
    ...p,
  });

beforeEach(() => {
  useStore.setState({ selecionadas: [], confirmarId: null, amigoAberto: null });
});

describe("levar até uma obra", () => {
  it("a obra escondida por TUDO aparece na tela", () => {
    tudoEscondendo();
    expect(naTela()).not.toContain(ALVO.id);

    useStore.getState().irParaObra(ALVO);
    expect(naTela()).toContain(ALVO.id);
  });

  it("volta para a estante, venha de onde vier", () => {
    tudoEscondendo();
    useStore.getState().irParaObra(ALVO);
    expect(useStore.getState().secao).toBe("lib");
  });

  it("fecha a coleção aberta — ela mostra só o que é dela", () => {
    tudoEscondendo();
    useStore.getState().irParaObra(ALVO);
    expect(useStore.getState().pastaAberta).toBe(null);
  });

  it("deixa o nome na busca, para a estante de um cartão se explicar", () => {
    tudoEscondendo();
    useStore.getState().irParaObra(ALVO);
    expect(useStore.getState().busca).toBe("Vagabond");
  });

  it("fecha a paleta", () => {
    tudoEscondendo();
    useStore.getState().irParaObra(ALVO);
    expect(useStore.getState().paletaAberta).toBe(false);
  });

  // ---------- a porta traiçoeira ----------
  // `mostrarArquivadas` não SOMA as arquivadas à lista: ligada, ela troca
  // a lista pelas arquivadas (ver `filtrarObras`). Ou seja, um valor fixo
  // erra metade das vezes, e erra calado — a estante fica vazia com a
  // busca preenchida, parecendo que a obra sumiu.
  it("achar uma obra arquivada liga o arquivo", () => {
    tudoEscondendo();
    useStore.getState().irParaObra(ARQUIVADA);
    expect(useStore.getState().mostrarArquivadas).toBe(true);
    expect(naTela()).toContain(ARQUIVADA.id);
  });

  it("achar uma obra viva desliga o arquivo", () => {
    tudoEscondendo({ mostrarArquivadas: true });
    useStore.getState().irParaObra(ALVO);
    expect(useStore.getState().mostrarArquivadas).toBe(false);
    expect(naTela()).toContain(ALVO.id);
  });

  it("sem obra, não faz nada — e não quebra", () => {
    tudoEscondendo();
    expect(() => useStore.getState().irParaObra(null)).not.toThrow();
    expect(useStore.getState().secao).toBe("social");
    expect(useStore.getState().paletaAberta).toBe(true);
  });
});

// ---------- ir DIRETO a um modo ----------
// O botão da barra cicla porque é um botão só; o comando da paleta diz
// para onde ir. Se ele ciclasse, "Ver em grade" a partir do compacto
// terminaria na lista — o oposto do rótulo.
describe("escolher o modo de ver", () => {
  it("vai para o modo pedido, e não para o próximo do ciclo", () => {
    useStore.setState({ viewMode: "compacto" });
    useStore.getState().setView("grade");
    expect(useStore.getState().viewMode).toBe("grade");
  });

  it("aceita os três modos que existem", () => {
    for (const v of VIEWS) {
      useStore.getState().setView(v);
      expect(useStore.getState().viewMode).toBe(v);
    }
  });

  // O valor chega de uma lista de comandos hoje; o mesmo saneamento que
  // protege a leitura do localStorage protege esta porta.
  it("um modo que não existe cai no padrão, e não deixa a barra sem ícone", () => {
    useStore.getState().setView("kanban");
    expect(VIEWS).toContain(useStore.getState().viewMode);
  });

  it("o botão da barra continua ciclando", () => {
    useStore.getState().setView("lista");
    useStore.getState().ciclarView();
    expect(useStore.getState().viewMode).toBe("grade");
    useStore.getState().ciclarView();
    expect(useStore.getState().viewMode).toBe("compacto");
    useStore.getState().ciclarView();
    expect(useStore.getState().viewMode).toBe("lista");
  });
});
