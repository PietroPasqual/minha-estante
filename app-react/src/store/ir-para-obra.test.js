import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("../services/socialService", () => ({ registrarVisita: vi.fn(async () => {}) }));

import { useStore } from "./useStore";
import { filtrarObras } from "../lib/filtros";
import { TAG_ARQUIVO } from "../lib/arquivo";

// ---------- "vá para esta obra", vindo de fora da estante ----------
// A seção "Em alta" precisava de um destino para o "Abrir na minha
// estante", e o app não tem página de obra: abrir a FICHA dela é o que
// "ir para uma obra" significa aqui (o mesmo destino da paleta de
// comandos). Esta ação é a porta, e ela mexe em três coisas de uma vez —
// seção, aba e ficha —, que é o motivo de ter teste próprio.

const OBRA = { id: "o1", name: "Berserk", status: "comecar" };

beforeEach(() => {
  localStorage.clear();
  useStore.setState({ secao: "alta", aba: "lendo", formAberto: null });
});

describe("irParaObra", () => {
  it.each([false, true])(
    "deixa o destino visível mesmo com filtros, pasta e arquivo incompatíveis (arquivada: %s)",
    (arquivada) => {
      const obra = { ...OBRA, tipo: "anime", tags: arquivada ? [TAG_ARQUIVO] : [] };
      useStore.setState({
        obras: [obra],
        busca: "outro título",
        filtroTipo: "livro",
        tagsAtivas: ["terror"],
        notaMin: 9,
        pastaAberta: "outra pasta",
        mostrarArquivadas: !arquivada,
        buscaCatalogo: "Frieren",
        tipoCatalogo: "anime",
        viewMode: "compacto",
        ordem: "az",
      });
      useStore.getState().irParaObra(obra);
      useStore.getState().fecharForm();
      const s = useStore.getState();
      expect(
        filtrarObras(s.obras, {
          aba: s.aba,
          busca: s.busca,
          tipo: s.filtroTipo,
          tags: s.tagsAtivas,
          notaMin: s.notaMin,
          mostrarArquivadas: s.mostrarArquivadas,
        })
      ).toEqual([obra]);
      expect(s.pastaAberta).toBeNull();
      expect(s.obras[0].tags).toEqual(obra.tags);
      expect(s).toMatchObject({
        buscaCatalogo: "Frieren",
        tipoCatalogo: "anime",
        viewMode: "compacto",
        ordem: "az",
      });
      expect(localStorage.getItem("estante:filtro-tipo")).toBe("");
    }
  );

  it("volta para a estante com a ficha da obra aberta", () => {
    useStore.getState().irParaObra(OBRA);

    expect(useStore.getState().secao).toBe("lib");
    expect(useStore.getState().formAberto).toBe(OBRA);
  });

  // ---------- por que a aba vai junto ----------
  // Uma obra recém-adicionada nasce em "Começar". Quem estava na aba
  // "Lendo" fecharia a ficha numa estante onde a obra não aparece — e a
  // conclusão natural é que ela não foi salva.
  it("leva a aba para o status da obra", () => {
    useStore.getState().irParaObra(OBRA);
    expect(useStore.getState().aba).toBe("comecar");
    // É a aba em que a pessoa FICA: o `setAba` grava a escolha no
    // aparelho, como qualquer troca de aba feita à mão.
    expect(localStorage.getItem("estante:tab")).toContain("comecar");
  });

  it("status que não é aba deixa a aba como estava", () => {
    useStore.getState().irParaObra({ id: "o2", name: "Sem status" });
    expect(useStore.getState().aba).toBe("lendo");
    expect(useStore.getState().formAberto).toMatchObject({ id: "o2" });

    useStore.getState().irParaObra({ id: "o3", status: "inventado" });
    expect(useStore.getState().aba).toBe("lendo");
  });

  // Sem obra não há destino: abrir o formulário vazio aqui criaria uma
  // "Nova obra" que ninguém pediu, por cima da tela de quem só tocou num
  // aviso que já tinha expirado.
  it("sem obra, não faz nada", () => {
    useStore.getState().irParaObra(null);
    expect(useStore.getState().secao).toBe("alta");
    expect(useStore.getState().formAberto).toBe(null);
  });
});
