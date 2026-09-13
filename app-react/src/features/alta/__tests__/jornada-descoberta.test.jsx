import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("../../../services/capitulosService", () => ({
  buscarSugestoes: vi.fn(async () => []),
  esperaDoAniList: () => 0,
  buscarCapitulos: vi.fn(async () => null),
  buscarVolumes: vi.fn(async () => null),
}));
vi.mock("../../../services/midiasService", () => ({
  vincular: vi.fn(async () => "m1"),
  buscarMidia: vi.fn(async () => null),
}));
vi.mock("../../../services/estanteService", () => ({
  criarObra: vi.fn(async (obra) => ({ ...obra, id: "o1" })),
  NotaNaoSalva: class NotaNaoSalva extends Error {},
}));
vi.mock("../../../services/notasService", () => ({ notasDaComunidade: vi.fn(async () => ({})) }));
vi.mock("../../../services/feedService", () => ({ publicarAtividades: vi.fn(async () => {}) }));
vi.mock("../../../lib/media", () => ({
  ehCelular: () => false,
  prefereMenosMovimento: () => true,
  prefereTemaEscuro: () => false,
  focoAutomatico: () => false,
}));

import { buscarSugestoes } from "../../../services/capitulosService";
import { buscarMidia, vincular } from "../../../services/midiasService";
import { criarObra } from "../../../services/estanteService";
import { useStore } from "../../../store/useStore";
import { useObrasFiltradas } from "../../../hooks/useObrasFiltradas";
import { chaveRascunhoObra, lerRascunhoObra, salvarRascunhoObra } from "../../../lib/rascunhoObra";
import { _reiniciar } from "../../../lib/armazenamento";
import { filaLer, filaLimpar } from "../../../lib/fila";
import BuscaCatalogo from "../BuscaCatalogo";
import FichaMidia from "../FichaMidia";
import ObraForm from "../../estante/ObraForm";

// Integra componentes, hooks e ações REAIS. Só os serviços externos são
// dublados: o teste não usa credenciais nem grava em contas de verdade.
function Jornada() {
  const secao = useStore((s) => s.secao);
  const form = useStore((s) => s.formAberto);
  const user = useStore((s) => s.user);
  const visiveis = useObrasFiltradas();
  return (
    <>
      {secao === "alta" ? (
        <BuscaCatalogo />
      ) : (
        <ul aria-label="Obras visíveis">
          {visiveis.map((o) => (
            <li key={o.id}>{o.name}</li>
          ))}
        </ul>
      )}
      <FichaMidia />
      {form && <ObraForm key={chaveRascunhoObra(user?.id, form)} />}
    </>
  );
}

const SUGESTAO = {
  id: "a1",
  titulo: "Frieren",
  tipo: "anime",
  capa: "https://exemplo/frieren.jpg",
  sinopse: "Uma elfa redescobre os laços construídos ao longo de sua jornada.",
  generos: ["Fantasy"],
  altTitles: [],
  ids: { anilist: "154587" },
  total: 28,
  ano: 2023,
};
const online = (value) => Object.defineProperty(navigator, "onLine", { value, configurable: true });

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  _reiniciar();
  filaLimpar();
  online(true);
  buscarSugestoes.mockResolvedValue([SUGESTAO]);
  vincular.mockResolvedValue("m1");
  criarObra.mockImplementation(async (obra) => ({ ...obra, id: "o1" }));
  useStore.setState({
    user: { id: "u1" },
    obras: [],
    perfil: null,
    secao: "alta",
    aba: "lendo",
    buscaCatalogo: "",
    tipoCatalogo: "anime",
    fichaAberta: null,
    formAberto: null,
    notasComunidade: {},
    toast: null,
    busca: "Berserk",
    filtroTipo: "manga",
    tagsAtivas: ["terror"],
    notaMin: 9,
    mostrarArquivadas: true,
    pastaAberta: "Antiga",
  });
});
afterEach(() => {
  cleanup();
  online(true);
});

const pesquisar = async (termo = "Frieren") => {
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: termo } });
  return screen.findByRole("button", { name: `Ver a ficha de ${termo}` });
};

describe("descobrir → conhecer → adicionar → encontrar na estante", () => {
  it("atravessa a jornada sem gravar na consulta, sem duplicar e preservando a busca ao voltar", async () => {
    render(<Jornada />);
    fireEvent.click(await pesquisar());
    const ficha = screen.getByRole("dialog", { name: "Ficha de Frieren" });
    expect(within(ficha).getByText(SUGESTAO.sinopse)).toBeTruthy();
    expect(vincular).not.toHaveBeenCalled();
    expect(criarObra).not.toHaveBeenCalled();
    expect(buscarMidia).not.toHaveBeenCalled();

    fireEvent.click(within(ficha).getByRole("button", { name: "Adicionar Frieren em Começar" }));
    const abrir = await within(ficha).findByRole("button", {
      name: "Abrir Frieren na minha estante",
    });
    expect(criarObra).toHaveBeenCalledTimes(1);
    expect(criarObra.mock.calls[0][0]).toMatchObject({
      name: "Frieren",
      tipo: "anime",
      chapter: 0,
      status: "comecar",
      midia_id: "m1",
      cover_url: SUGESTAO.capa,
    });
    fireEvent.click(abrir);
    expect(screen.queryByRole("dialog", { name: "Ficha de Frieren" })).toBeNull();
    expect(screen.getByLabelText("Nome *").value).toBe("Frieren");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(
      within(screen.getByRole("list", { name: "Obras visíveis" })).getByText("Frieren")
    ).toBeTruthy();
    expect(useStore.getState().pastaAberta).toBeNull();

    act(() => useStore.getState().setSecao("alta"));
    expect(screen.getByRole("searchbox").value).toBe("Frieren");
    await screen.findByRole("button", { name: "Abrir Frieren na minha estante" });
    expect(criarObra).toHaveBeenCalledTimes(1);
  });

  it("o cadastro manual após busca vazia preserva seu termo sem consumir outro rascunho", async () => {
    buscarSugestoes.mockResolvedValue([]);
    const chaveManual = chaveRascunhoObra("u1", {});
    salvarRascunhoObra(chaveManual, { nome: "Berserk", tipo: "manga" });
    render(<Jornada />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Minha história" } });
    fireEvent.click(await screen.findByRole("button", { name: "Cadastrar à mão" }));
    expect(screen.getByLabelText("Nome *").value).toBe("Minha história");
    expect(screen.getByText("Episódio atual")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(lerRascunhoObra(chaveManual)).toMatchObject({ nome: "Berserk" });
    expect(screen.getByRole("searchbox").value).toBe("Minha história");
    expect(criarObra).not.toHaveBeenCalled();
  });

  it("sem conexão após encontrar a obra, guarda uma única cópia na fila e permite abri-la", async () => {
    render(<Jornada />);
    await pesquisar();
    online(false);
    vincular.mockResolvedValue(null);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar Frieren em Começar" }));
    await waitFor(() => expect(filaLer()).toHaveLength(1));
    expect(criarObra).not.toHaveBeenCalled();
    expect(useStore.getState().toast.msg).toContain("salvo no aparelho");
    fireEvent.click(await screen.findByRole("button", { name: "Abrir Frieren na minha estante" }));
    expect(screen.getByLabelText("Nome *").value).toBe("Frieren");
    expect(filaLer()).toHaveLength(1);
  });

  it("trocar o contexto de um formulário aberto separa os campos e os rascunhos", () => {
    render(<Jornada />);
    const origem = { name: "Frieren", tipo: "anime" };
    act(() => useStore.getState().abrirForm(origem));
    fireEvent.change(screen.getByLabelText("Nome *"), {
      target: { value: "Frieren — edição pessoal" },
    });
    act(() => useStore.getState().abrirForm({ name: "Berserk", tipo: "manga" }));
    expect(screen.getByLabelText("Nome *").value).toBe("Berserk");
    act(() => useStore.getState().abrirForm(origem));
    expect(screen.getByLabelText("Nome *").value).toBe("Frieren — edição pessoal");
  });
});
