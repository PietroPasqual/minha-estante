import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, act, waitFor } from "@testing-library/react";

const atualizarObra = vi.hoisted(() => vi.fn(async (id, campos) => ({ id, ...campos })));
vi.mock("../../services/estanteService", async (importOriginal) => ({
  ...(await importOriginal()),
  listarObras: vi.fn(async () => []),
  atualizarObra: (...a) => atualizarObra(...a),
  criarObra: vi.fn(async (o) => ({ ...o, id: "novo" })),
  removerObra: vi.fn(async () => {}),
  lerObra: vi.fn(async () => null),
}));
vi.mock("../../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));

import { useStore } from "../../store/useStore";
import Estante from "../../features/estante/Estante";
// O aviso vive na RAIZ do app, não dentro da estante — sem montá-lo
// junto, o Desfazer não existe na árvore para ser clicado.
import Toast from "../Toast";

const obra = (p = {}) => ({
  id: "1",
  name: "Friends",
  chapter: 227,
  status: "lendo",
  favorite: false,
  tags: [],
  cover_url: null,
  link: "",
  rating: null,
  notes: null,
  last_chapter: 228,
  first_chapter: null,
  pub_status: "lancamento",
  tipo: "serie",
  temporada: null,
  serie: null,
  compartilhada_de: null,
  volumes: null,
  releituras: [],
  updated_at: "2026-01-04T12:00:00.000Z",
  created_at: "2026-01-01T12:00:00.000Z",
  ...p,
});

const montar = (o) => {
  useStore.setState({
    obras: [o],
    user: { id: "u1" },
    aba: "todos",
    secao: "lib",
    busca: "",
    filtroTipo: "",
    ordem: "recent",
    tagsAtivas: [],
    notaMin: 0,
    viewMode: "lista",
    carregando: false,
    confirmarId: null,
    pastaAberta: null,
    toast: null,
    selecionadas: [],
    novidades: {},
    streak: { atual: 0, hojeLido: false },
    melhor: 0,
    leituras: [],
  });
  render(
    <>
      <Estante />
      <Toast />
    </>
  );
};

const atual = () => useStore.getState().obras[0];
const mais = () => screen.getByRole("button", { name: /^Aumentar / });
// A obra padrão destes testes é uma SÉRIE, então o botão diz "Rever".
// Em mangá ele diz "Reler" — o describe do fim prende os dois.
const botaoReler = () => screen.getByRole("button", { name: /Re(ler|ver)/i });

beforeEach(() => {
  localStorage.clear();
  atualizarObra.mockClear();
});
afterEach(cleanup);

// ---------- 1. Chegar ao fim finaliza sozinha ----------
describe("bater no último episódio finaliza a obra", () => {
  it("o + no 227/228 leva a obra para Finalizado", async () => {
    montar(obra());
    fireEvent.click(mais());
    await waitFor(() => expect(atual().status).toBe("finalizado"));
    expect(atual().chapter).toBe(228);
  });

  it("e avisa, sem sumir com a obra em silêncio", async () => {
    montar(obra());
    fireEvent.click(mais());
    await waitFor(() => expect(screen.getByText(/Chegou ao fim de "Friends"/)).toBeTruthy());
  });

  // O total vem de uma API, e a API às vezes está atrasada: o MangaDex
  // dizia que Lookism tinha 618 capítulos enquanto a obra continuava
  // saindo. Sem o desfazer, a saída seria mexer no status à mão.
  it("o Desfazer devolve a obra ao status anterior", async () => {
    montar(obra({ status: "em_pausa" }));
    fireEvent.click(mais());
    await waitFor(() => expect(atual().status).toBe("finalizado"));

    fireEvent.click(screen.getByRole("button", { name: /Desfazer/i }));
    await waitFor(() => expect(atual().status).toBe("em_pausa"));
  });

  // A maioria dos manhwas em lançamento não tem total conhecido.
  it("obra sem total conhecido nunca finaliza sozinha", async () => {
    montar(obra({ last_chapter: null }));
    fireEvent.click(mais());
    await waitFor(() => expect(atual().chapter).toBe(228));
    expect(atual().status).toBe("lendo");
  });

  it("no meio do caminho não acontece nada", async () => {
    montar(obra({ chapter: 100 }));
    fireEvent.click(mais());
    await waitFor(() => expect(atual().chapter).toBe(101));
    expect(atual().status).toBe("lendo");
  });
});

// ---------- 2. A trava ----------
describe("obra finalizada não mexe mais no capítulo", () => {
  it("os steppers somem", () => {
    montar(obra({ status: "finalizado", chapter: 228 }));
    expect(screen.queryByRole("button", { name: /^Aumentar / })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Diminuir / })).toBeNull();
  });

  it("e o número deixa de ser um botão de digitar", () => {
    montar(obra({ status: "finalizado", chapter: 228 }));
    expect(screen.queryByTitle(/Toque para digitar/)).toBeNull();
    expect(screen.getByText("228")).toBeTruthy();
  });

  // A trava é no store, não só na tela: sem isso, qualquer outro caminho
  // (o modo compacto, um atalho futuro) furaria a regra.
  it("a ação em si recusa, mesmo chamada direto", () => {
    montar(obra({ status: "finalizado", chapter: 228 }));
    act(() => {
      useStore.getState().mudarCap("1", -1);
    });
    expect(atual().chapter).toBe(228);
    act(() => {
      useStore.getState().definirCap("1", 5);
    });
    expect(atual().chapter).toBe(228);
  });

  // ---------- este teste dizia o CONTRÁRIO ----------
  // Ele se chamava "voltar para Lendo destrava" e afirmava que tirar do
  // "Finalizado" era a saída de sempre. Passou a ser mentira para quem
  // chegou ao fim de um total conhecido: é justamente essa saída que a
  // trava de status fecha. Ver `statusTravado` em lib/releitura.js.
  it("quem chegou ao fim não volta para Lendo pelo status", async () => {
    montar(obra({ status: "finalizado", chapter: 228, last_chapter: 228 }));
    await act(async () => {
      await useStore.getState().mudarStatus("1", "lendo");
    });
    expect(atual().status).toBe("finalizado");
    // e o capítulo continua travado, porque nada mudou
    expect(screen.queryByRole("button", { name: /^Diminuir / })).toBeNull();
  });

  // O outro lado, e é o que impede a trava de prender quem não deveria:
  // sem total conhecido, ninguém "chegou ao fim" — alguém marcou.
  it("finalizada à mão, sem total, continua voltando para Lendo", async () => {
    montar(obra({ status: "finalizado", chapter: 228, last_chapter: null }));
    await act(async () => {
      await useStore.getState().mudarStatus("1", "lendo");
    });
    expect(atual().status).toBe("lendo");
    expect(screen.getByRole("button", { name: /^Diminuir / })).toBeTruthy();
  });

  // A segunda saída: saiu capítulo novo, e o status abre sozinho.
  it("com capítulo novo à vista, o status volta a mudar", async () => {
    montar(obra({ status: "finalizado", chapter: 228, last_chapter: 229 }));
    await act(async () => {
      await useStore.getState().mudarStatus("1", "lendo");
    });
    expect(atual().status).toBe("lendo");
  });
});

// ---------- 3. Reler ----------
describe("o botão Reler", () => {
  it("só aparece em obra finalizada", () => {
    montar(obra());
    expect(screen.queryByRole("button", { name: /Re(ler|ver)/i })).toBeNull();
    cleanup();
    montar(obra({ status: "finalizado" }));
    expect(botaoReler()).toBeTruthy();
  });

  it("zera o capítulo, devolve para Lendo e conta a vez", async () => {
    montar(obra({ status: "finalizado", chapter: 228 }));
    fireEvent.click(botaoReler());

    await waitFor(() => expect(atual().status).toBe("lendo"));
    expect(atual().chapter).toBe(0);
    expect(atual().releituras).toHaveLength(1);
  });

  it("depois de reler, os steppers voltam", async () => {
    montar(obra({ status: "finalizado", chapter: 228 }));
    fireEvent.click(botaoReler());
    await waitFor(() => expect(screen.getByRole("button", { name: /^Aumentar / })).toBeTruthy());
  });

  it("grava a releitura no banco", async () => {
    montar(obra({ status: "finalizado", chapter: 228 }));
    fireEvent.click(botaoReler());
    await waitFor(() => expect(atualizarObra).toHaveBeenCalled());
    const [, campos] = atualizarObra.mock.calls[0];
    expect(campos.status).toBe("lendo");
    expect(campos.chapter).toBe(0);
    expect(campos.releituras).toHaveLength(1);
  });

  // A coluna só existe depois do supabase/releituras.sql. Sem ela o
  // PostgREST recusa a gravação INTEIRA, e a obra nem voltaria para
  // "Lendo" — perde-se a contagem, não a releitura.
  it("sem a coluna no banco, a releitura acontece mesmo assim", async () => {
    atualizarObra.mockImplementationOnce(() => {
      const e = new Error("column obras.releituras does not exist");
      e.code = "42703";
      return Promise.reject(e);
    });
    montar(obra({ status: "finalizado", chapter: 228 }));
    fireEvent.click(botaoReler());

    await waitFor(() => expect(atualizarObra).toHaveBeenCalledTimes(2));
    // a segunda tentativa vai sem o campo que o banco não conhece
    const [, segunda] = atualizarObra.mock.calls[1];
    expect(segunda.releituras).toBeUndefined();
    expect(segunda.status).toBe("lendo");
    expect(atual().status).toBe("lendo");
  });
});

// ---------- 4. O selo ----------
describe("o selo do card", () => {
  it("não aparece na primeira leitura", () => {
    montar(obra());
    expect(screen.queryByText(/ª vez/)).toBeNull();
  });

  it("aparece a partir da segunda", () => {
    montar(obra({ releituras: ["2026-08-06T02:15:00.000Z"] }));
    expect(screen.getByText(/2ª vez/)).toBeTruthy();
  });

  it("conta certo depois de reler de novo", async () => {
    montar(obra({ status: "finalizado", chapter: 228, releituras: ["2025-01-01T00:00:00.000Z"] }));
    fireEvent.click(botaoReler());
    await waitFor(() =>
      expect(document.querySelector(".badge.releitura").textContent).toMatch(/3ª vez/)
    );
  });

  // O aviso também conta, e diz a mesma coisa que o selo — se um dia os
  // dois discordarem, é porque a contagem passou a ser feita duas vezes.
  it("o aviso do Reler diz a mesma vez que o selo", async () => {
    montar(obra({ status: "finalizado", chapter: 228, releituras: ["2025-01-01T00:00:00.000Z"] }));
    fireEvent.click(botaoReler());
    await waitFor(() => {
      const selo = document.querySelector(".badge.releitura").textContent;
      const aviso = document.querySelector(".toast").textContent;
      expect(aviso).toMatch(/3ª vez começando agora/);
      expect(selo).toMatch(/3ª vez/);
    });
  });
});

// ---------- 5. A palavra certa para cada mídia ----------
// "Reler" num dorama é o mesmo erro que "cap." num anime: o app fala de
// mangá e de série com as mesmas palavras, e quase todas as que servem
// para um soam estranhas para o outro.
describe("o verbo segue o tipo da obra", () => {
  it("série manda REVER", () => {
    montar(obra({ status: "finalizado", tipo: "serie" }));
    expect(screen.getByRole("button", { name: /Rever/i })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^↺ Reler$/ })).toBeNull();
  });

  it("dorama e filme também", () => {
    montar(obra({ status: "finalizado", tipo: "dorama" }));
    expect(screen.getByRole("button", { name: /Rever/i })).toBeTruthy();
    cleanup();
    montar(obra({ status: "finalizado", tipo: "filme" }));
    expect(screen.getByRole("button", { name: /Rever/i })).toBeTruthy();
  });

  it("mangá e livro mandam RELER", () => {
    montar(obra({ status: "finalizado", tipo: "manga" }));
    expect(screen.getByRole("button", { name: /Reler/i })).toBeTruthy();
    cleanup();
    montar(obra({ status: "finalizado", tipo: "livro" }));
    expect(screen.getByRole("button", { name: /Reler/i })).toBeTruthy();
  });

  it("obra sem tipo cai em mangá, que é o default da coluna", () => {
    montar(obra({ status: "finalizado", tipo: undefined }));
    expect(screen.getByRole("button", { name: /Reler/i })).toBeTruthy();
  });
});
