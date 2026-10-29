import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("../../../services/capitulosService", () => ({
  buscarCapitulos: vi.fn(async () => null),
  buscarVolumes: vi.fn(async () => null),
  buscarSugestoes: vi.fn(async () => []),
  esperaDoAniList: () => 0,
}));
vi.mock("../../../services/midiasService", () => ({ vincular: vi.fn(async () => null) }));

import { _reiniciar } from "../../../lib/armazenamento";
import { chaveRascunhoObra, lerRascunhoObra, salvarRascunhoObra } from "../../../lib/rascunhoObra";
import { useStore } from "../../../store/useStore";
import ObraForm from "../ObraForm";
import { inteiro } from "./obraFormInteiro";

const chaveNova = () => chaveRascunhoObra("u1", {});
const limpar = () => screen.getByRole("button", { name: "Limpar tudo" });

beforeEach(() => {
  cleanup();
  localStorage.clear();
  _reiniciar();
  window.matchMedia = (q) => ({
    matches: false,
    media: q,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  });
  useStore.setState({ formAberto: {}, user: { id: "u1" }, toast: null });
});

afterEach(cleanup);

// ---------- o cadastro que chega escrito ----------
// Fotografado pelo dono: "Nova obra" abria com o preenchimento de outra
// obra — inclusive mapa de volumes e temporada, que são justamente os
// campos que não fazem sentido herdados. O rascunho guarda para proteger
// de saída sem querer, e sem uma porta de saída ele vira isto.
describe("limpar o formulário inteiro", () => {
  it("apaga o que sobrou do rascunho, inclusive volumes e temporada", () => {
    salvarRascunhoObra(chaveNova(), {
      tipo: "serie",
      nome: "Obra de ontem",
      chap: 81,
      volumes: "1:1-12, 2:13-24",
      temporada: "2",
      ultimo: "24",
    });
    inteiro(render(<ObraForm />));
    expect(screen.getByLabelText("Nome *").value).toBe("Obra de ontem");

    fireEvent.click(limpar());

    expect(screen.getByLabelText("Nome *").value).toBe("");
    expect(screen.getByLabelText("Capítulo atual").value).toBe("1");
    expect(screen.getByLabelText(/^Volumes/).value).toBe("");
    expect(screen.getByLabelText(/^Capítulo final/).value).toBe("");
    // O campo de temporada é do tipo série: voltando ao cadastro em
    // branco (mangá), ele deixa de existir junto com o número herdado.
    expect(screen.queryByLabelText("Temporada")).toBeNull();
    expect(lerRascunhoObra(chaveNova())).toBeNull();
  });

  it("não fecha a tela: quem limpou quer continuar cadastrando", () => {
    inteiro(render(<ObraForm />));
    fireEvent.change(screen.getByLabelText("Nome *"), { target: { value: "Berserk" } });
    fireEvent.click(limpar());

    expect(useStore.getState().formAberto).toEqual({});
    expect(screen.getByText("Nova obra")).toBeTruthy();
  });

  it("dá para voltar atrás pelo aviso", () => {
    inteiro(render(<ObraForm />));
    fireEvent.change(screen.getByLabelText("Nome *"), { target: { value: "Dandadan" } });
    fireEvent.change(screen.getByLabelText(/^Volumes/), { target: { value: "1:1-9" } });
    fireEvent.click(limpar());
    expect(screen.getByLabelText("Nome *").value).toBe("");

    act(() => useStore.getState().toast.desfazer());

    expect(screen.getByLabelText("Nome *").value).toBe("Dandadan");
    expect(screen.getByLabelText(/^Volumes/).value).toBe("1:1-9");
    expect(lerRascunhoObra(chaveNova())).toMatchObject({ nome: "Dandadan" });
  });

  it("fica desligado enquanto não há nada para limpar", () => {
    inteiro(render(<ObraForm />));
    expect(limpar().disabled).toBe(true);

    fireEvent.change(screen.getByLabelText("Nome *"), { target: { value: "Frieren" } });
    expect(limpar().disabled).toBe(false);
  });

  // A descoberta abre esta tela com nome, tipo e capa já sabidos. Limpar
  // ali é apagar o que a PESSOA escreveu por cima, não o que a tela
  // anterior entregou — senão o caminho vira "redigite o que está à
  // vista".
  it("na descoberta, volta ao que o catálogo mandou", () => {
    useStore.setState({
      formAberto: { name: "Frieren", tipo: "anime", cover_url: "https://exemplo/capa.jpg" },
    });
    inteiro(render(<ObraForm />));
    fireEvent.change(screen.getByLabelText("Nome *"), { target: { value: "outra coisa" } });
    fireEvent.change(screen.getByLabelText(/^Temporadas/), { target: { value: "1:1-28" } });

    fireEvent.click(limpar());

    expect(screen.getByLabelText("Nome *").value).toBe("Frieren");
    expect(screen.getByLabelText("Capa (URL)").value).toBe("https://exemplo/capa.jpg");
    expect(screen.getByLabelText(/^Temporadas/).value).toBe("");
  });

  // Na edição a obra EXISTE: esvaziar os campos dela não é limpeza, é
  // perda. O botão desfaz as alterações e volta ao que está gravado.
  it("na edição, o botão desfaz as alterações em vez de esvaziar", () => {
    useStore.setState({
      formAberto: { id: "o1", name: "Vinland Saga", tipo: "manga", chapter: 12, status: "lendo" },
    });
    inteiro(render(<ObraForm />));
    fireEvent.change(screen.getByLabelText("Nome *"), { target: { value: "Vinland" } });

    fireEvent.click(screen.getByRole("button", { name: "Desfazer alterações" }));

    expect(screen.getByLabelText("Nome *").value).toBe("Vinland Saga");
    expect(lerRascunhoObra(chaveRascunhoObra("u1", { id: "o1" }))).toBeNull();
  });
});
