import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";

vi.mock("../../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../../../services/capitulosService", () => ({
  buscarCapitulos: vi.fn(async () => null),
  buscarSugestoes: vi.fn(async () => []),
}));
vi.mock("../../../services/capaService", () => ({ enviarCapa: vi.fn() }));

import { useStore } from "../../../store/useStore";
import ObraForm from "../ObraForm";
import { inteiro } from "./obraFormInteiro";

// ---------- obra nova não quer dizer formulário vazio ----------
// A descoberta abre esta tela como SAÍDA quando não dá para adicionar a
// obra direto — mídia sem vínculo de catálogo, por exemplo (ver
// `adicionarDoCatalogo`). O que se sabe da obra tem de chegar aqui: sem
// isso, a pessoa redigita o nome que está à vista na tela de onde veio,
// que é a pior forma de "recuperação".
//
// A guarda antiga era `formAberto.id ? formAberto : null` para TUDO, e
// ela jogava fora os campos preenchidos junto com o resto.
describe("formulário aberto com dados, mas sem obra", () => {
  beforeEach(() => useStore.setState({ user: { id: "u1" }, obras: [], toast: null }));
  afterEach(cleanup);

  const abrirCom = (campos) => {
    useStore.setState({ formAberto: campos });
    return inteiro(render(<ObraForm />));
  };

  it("preenche nome, tipo e capa, e continua sendo obra NOVA", () => {
    const { container } = abrirCom({
      name: "Frieren",
      tipo: "anime",
      cover_url: "https://exemplo/capa.jpg",
      status: "comecar",
    });

    expect(container.textContent).toContain("Nova obra");
    expect(container.querySelector("#f-name").value).toBe("Frieren");
    expect(container.querySelector("#f-cover").value).toBe("https://exemplo/capa.jpg");
    // O tipo escolhido muda os rótulos da tela inteira: é ele que decide
    // se a obra se conta em capítulos ou em episódios.
    expect(container.textContent).toContain("Episódio atual");
  });

  it("sem dados nenhum, abre em branco como sempre", () => {
    const { container } = abrirCom({});
    expect(container.textContent).toContain("Nova obra");
    expect(container.querySelector("#f-name").value).toBe("");
    expect(container.textContent).toContain("Capítulo atual");
  });

  // A obra que EXISTE continua mandando: editar não pode passar a ler
  // campos de lugar nenhum.
  it("editar uma obra segue lendo a obra", () => {
    const { container } = abrirCom({
      id: "o1",
      name: "Berserk",
      tipo: "manga",
      chapter: 10,
      status: "lendo",
    });

    expect(container.textContent).toContain("Editar obra");
    expect(container.querySelector("#f-name").value).toBe("Berserk");
    expect(container.querySelector("#f-chap").value).toBe("10");
  });
});

describe("anotações ao editar outros campos", () => {
  const salvarOriginal = useStore.getState().salvarObra;
  let salvar;
  beforeEach(() => {
    salvar = vi.fn(async () => {});
    useStore.setState({ user: { id: "u1" }, salvarObra: salvar });
  });
  afterEach(() => {
    cleanup();
    useStore.setState({ salvarObra: salvarOriginal });
  });

  const editar = (extra = {}) => {
    useStore.setState({ formAberto: { id: "o1", name: "Berserk", ...extra } });
    return inteiro(render(<ObraForm />));
  };

  it.each([undefined, null, "anotação existente"])(
    "salvar outro campo preserva a anotação sem alteração (%s)",
    async (notes) => {
      const { container } = editar(notes === undefined ? {} : { notes });
      fireEvent.change(container.querySelector("#f-name"), { target: { value: "Novo nome" } });
      fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
      await waitFor(() => expect(salvar).toHaveBeenCalled());
      expect(salvar.mock.calls[0][0]).not.toHaveProperty("notes");
      expect(salvar.mock.calls[0][0].name).toBe("Novo nome");
    }
  );

  it("apagar uma anotação carregada continua enviando a exclusão explícita", async () => {
    const { container } = editar({ notes: "texto anterior" });
    fireEvent.change(container.querySelector("#f-notes"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(salvar).toHaveBeenCalled());
    expect(salvar.mock.calls[0][0]).toHaveProperty("notes", null);
  });

  it("alterar a anotação continua enviando o novo texto", async () => {
    const { container } = editar({ notes: null });
    fireEvent.change(container.querySelector("#f-notes"), { target: { value: "novo texto" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(salvar).toHaveBeenCalled());
    expect(salvar.mock.calls[0][0]).toHaveProperty("notes", "novo texto");
  });
});
