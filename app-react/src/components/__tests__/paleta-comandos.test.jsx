import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";

vi.mock("../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));

import { useStore } from "../../store/useStore";
import PaletaComandos from "../PaletaComandos";

const obra = (id, name, extra = {}) => ({
  id,
  name,
  chapter: 1,
  status: "lendo",
  updated_at: "2026-01-01",
  ...extra,
});

const ESTANTE = [obra("1", "One Piece"), obra("2", "Berserk"), obra("3", "Vagabond")];

const montar = (p = {}) =>
  useStore.setState({
    obras: ESTANTE,
    paletaAberta: true,
    secao: "lib",
    aba: "lendo",
    busca: "",
    filtroTipo: "",
    tagsAtivas: [],
    notaMin: 0,
    pastaAberta: null,
    mostrarArquivadas: false,
    formAberto: null,
    statsAberto: false,
    roletaAberta: false,
    viewMode: "lista",
    toast: null,
    // jsdom fala "en-US", e o padrão do app segue o navegador
    idioma: "pt",
    ...p,
  });

const campo = () => screen.getByRole("combobox");
const opcoes = () => screen.queryAllByRole("option");
const marcada = () => opcoes().find((o) => o.getAttribute("aria-selected") === "true");

afterEach(cleanup);

describe("a paleta abre pronta para digitar", () => {
  it("o foco já está no campo — a paleta é chamada por teclado", () => {
    montar();
    render(<PaletaComandos />);
    expect(document.activeElement).toBe(campo());
  });

  it("sem nada digitado, mostra comandos e nenhuma obra", () => {
    montar();
    render(<PaletaComandos />);
    const rotulos = opcoes().map((o) => o.textContent);
    expect(rotulos.some((r) => r.includes("Nova obra"))).toBe(true);
    expect(rotulos.some((r) => r.includes("One Piece"))).toBe(false);
  });

  it("digitando, as obras aparecem", () => {
    montar();
    render(<PaletaComandos />);
    fireEvent.change(campo(), { target: { value: "berserk" } });
    expect(opcoes().map((o) => o.textContent.replace(/obra|comando/g, ""))).toEqual(["Berserk"]);
  });

  it("nada casando, diz que não achou em vez de mostrar lista vazia", () => {
    montar();
    render(<PaletaComandos />);
    fireEvent.change(campo(), { target: { value: "zzzz" } });
    expect(opcoes()).toHaveLength(0);
    expect(screen.getByText("Nada com esse nome.")).toBeTruthy();
  });
});

// ---------- o teclado é o ponto inteiro ----------
// Uma paleta que precisa do mouse para escolher o item não serve para
// nada: quem apertou ⌘K está com as mãos no teclado.
describe("as setas e o Enter", () => {
  it("o primeiro item já vem marcado, para o Enter ter alvo", () => {
    montar();
    render(<PaletaComandos />);
    expect(marcada()).toBe(opcoes()[0]);
  });

  it("a seta desce e sobe, e o foco NÃO sai do campo", () => {
    montar();
    render(<PaletaComandos />);
    fireEvent.keyDown(campo(), { key: "ArrowDown" });
    expect(marcada()).toBe(opcoes()[1]);
    expect(document.activeElement).toBe(campo());

    fireEvent.keyDown(campo(), { key: "ArrowUp" });
    expect(marcada()).toBe(opcoes()[0]);
  });

  it("a seta para no fim e no começo, sem dar a volta", () => {
    montar();
    render(<PaletaComandos />);
    // sobe estando no primeiro: continua no primeiro
    fireEvent.keyDown(campo(), { key: "ArrowUp" });
    expect(marcada()).toBe(opcoes()[0]);

    for (let i = 0; i < 40; i++) fireEvent.keyDown(campo(), { key: "ArrowDown" });
    const lista = opcoes();
    expect(marcada()).toBe(lista[lista.length - 1]);
  });

  // ---------- o caso que dá o resultado errado calado ----------
  // Com o marcado parado no quinto item, digitar mais uma letra troca a
  // lista embaixo dele — e o Enter executa o que ninguém escolheu.
  it("digitar volta a marca para o topo", () => {
    montar();
    render(<PaletaComandos />);
    fireEvent.keyDown(campo(), { key: "ArrowDown" });
    fireEvent.keyDown(campo(), { key: "ArrowDown" });
    fireEvent.change(campo(), { target: { value: "ver" } });
    expect(marcada()).toBe(opcoes()[0]);
  });

  it("o leitor de tela sabe qual está marcada", () => {
    montar();
    render(<PaletaComandos />);
    fireEvent.keyDown(campo(), { key: "ArrowDown" });
    expect(campo().getAttribute("aria-activedescendant")).toBe(opcoes()[1].id);
  });
});

describe("o Enter executa", () => {
  it("num comando, fecha a paleta e faz a ação", () => {
    montar();
    render(<PaletaComandos />);
    fireEvent.change(campo(), { target: { value: "estatísticas" } });
    fireEvent.keyDown(campo(), { key: "Enter" });
    expect(useStore.getState().statsAberto).toBe(true);
    expect(useStore.getState().paletaAberta).toBe(false);
  });

  it("numa obra, leva até ela", () => {
    montar();
    render(<PaletaComandos />);
    fireEvent.change(campo(), { target: { value: "vagabond" } });
    fireEvent.keyDown(campo(), { key: "Enter" });
    expect(useStore.getState().busca).toBe("Vagabond");
    expect(useStore.getState().paletaAberta).toBe(false);
  });

  it("com a lista vazia, o Enter não faz nada — e não quebra", () => {
    montar();
    render(<PaletaComandos />);
    fireEvent.change(campo(), { target: { value: "zzzz" } });
    expect(() => fireEvent.keyDown(campo(), { key: "Enter" })).not.toThrow();
    expect(useStore.getState().paletaAberta).toBe(true);
  });

  it("o clique do mouse faz o mesmo que o Enter", () => {
    montar();
    render(<PaletaComandos />);
    fireEvent.change(campo(), { target: { value: "sortear" } });
    fireEvent.click(opcoes()[0]);
    expect(useStore.getState().roletaAberta).toBe(true);
    expect(useStore.getState().paletaAberta).toBe(false);
  });
});
