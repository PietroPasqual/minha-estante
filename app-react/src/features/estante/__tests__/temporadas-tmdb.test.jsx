import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import ObraForm from "../ObraForm";

// O detalhe do TMDB traz quantos episódios tem cada temporada na MESMA
// resposta que traz o total. Montar isso à mão é o campo mais chato do
// formulário — dez linhas numa série longa — e a fonte já sabe.
const buscarCapitulos = vi.fn();
vi.mock("../../../services/capitulosService", () => ({
  buscarCapitulos: (...a) => buscarCapitulos(...a),
  buscarSugestoes: vi.fn(async () => []),
  buscarVolumes: vi.fn(async () => null),
}));

// Friends, como o TMDB devolve de verdade: dez temporadas, 236
// episódios. A temporada 0 ("Especiais", 39 itens) já foi descartada em
// lib/tmdb.js — aqui chega só o que vale.
const FRIENDS = {
  titulo: "Friends",
  total: 236,
  aprox: false,
  pub: "finalizado",
  capa: "",
  estadoTxt: "finalizada",
  temporadas: [
    { v: 1, de: 1, ate: 24 },
    { v: 2, de: 25, ate: 48 },
    { v: 3, de: 49, ate: 73 },
  ],
};

// `detalhes` abre a gaveta "Mais detalhes", onde o campo mora. A busca
// abre sozinha quando preenche — mas os testes que digitam ANTES da
// resposta precisam do campo já na tela.
const abrir = (tipo = "serie", extra = {}, detalhes = false) => {
  useStore.setState({
    formAberto: { id: "1", name: "Friends", tipo, chapter: 1, status: "lendo", tags: [], ...extra },
    user: { id: "u1" },
  });
  render(<ObraForm />);
  if (detalhes) fireEvent.click(screen.getByText(/Mais detalhes/));
};

const campoTemporadas = () => screen.getByLabelText(/Temporadas/i);
const buscar = () =>
  fireEvent.click(screen.getByRole("button", { name: /Buscar episódio final e capa/i }));

beforeEach(() => {
  cleanup();
  localStorage.clear();
  buscarCapitulos.mockReset();
  useStore.setState({ formAberto: null });
});

describe("o mapa de temporadas vem junto com a busca", () => {
  it("preenche o campo com as faixas que o TMDB deu", async () => {
    buscarCapitulos.mockResolvedValue(FRIENDS);
    abrir();
    buscar();
    await waitFor(() => expect(campoTemporadas().value).toBe("1:1-24, 2:25-48, 3:49-73"));
  });

  it("e conta na dica o que preencheu", async () => {
    buscarCapitulos.mockResolvedValue(FRIENDS);
    abrir();
    buscar();
    // O resumo do campo também diz "3 temporadas"; o que se quer aqui é
    // a linha da busca, com o total junto.
    await waitFor(() => expect(screen.getByText(/236 ep\. \+ 3 temporadas/i)).toBeTruthy());
  });

  // Mapa digitado é correção de quem assiste e sabe onde a fonte erra
  // (temporada dividida em duas partes, especial contado ou não).
  // Sobrescrever seria apagar trabalho manual com um palpite.
  it("não encosta em mapa que já estava preenchido", async () => {
    buscarCapitulos.mockResolvedValue(FRIENDS);
    abrir("serie", { volumes: [{ v: 1, de: 1, ate: 10 }] }, true);
    expect(campoTemporadas().value).toBe("1:1-10");
    buscar();
    await waitFor(() => expect(screen.getByText(/236/)).toBeTruthy());
    expect(campoTemporadas().value).toBe("1:1-10");
  });

  // O caso que a leitura pelo estado erraria: a resposta demora, e quem
  // não quis esperar começou a digitar o mapa. A closure guardou o
  // campo vazio de antes e apagaria o que foi digitado.
  it("nem em mapa digitado DURANTE a espera da resposta", async () => {
    let responder;
    buscarCapitulos.mockImplementation(
      () =>
        new Promise((r) => {
          responder = r;
        })
    );
    abrir("serie", {}, true);
    buscar();
    await waitFor(() => expect(responder).toBeTruthy());

    fireEvent.change(campoTemporadas(), { target: { value: "1:1-13" } });
    responder(FRIENDS);

    await waitFor(() => expect(screen.getByText(/236/)).toBeTruthy());
    expect(campoTemporadas().value).toBe("1:1-13");
  });

  // Filme não tem temporada, e `lerFilme` devolve a lista vazia de
  // propósito — o campo não pode ganhar um mapa inventado.
  //
  // A asserção era "o campo existe e continua vazio"; hoje o campo nem é
  // desenhado para filme (ver `familiaDoMapa`), que é a mesma promessa
  // levada até o fim: não há onde um mapa inventado aparecer.
  it("filme não ganha mapa nenhum", async () => {
    buscarCapitulos.mockResolvedValue({
      titulo: "Interestelar",
      total: 169,
      aprox: false,
      pub: "finalizado",
      capa: "",
      estadoTxt: "finalizada",
      temporadas: [],
    });
    abrir("filme", {}, true);
    fireEvent.click(screen.getByRole("button", { name: /Buscar duração e capa/i }));
    await waitFor(() => expect(screen.getByText(/169/)).toBeTruthy());
    expect(screen.queryByLabelText(/Volumes/i)).toBeNull();
  });

  // O total é opcional: uma série sem `number_of_episodes` no TMDB ainda
  // tem as temporadas, e elas valem por si.
  it("o mapa vem mesmo quando a contagem não veio", async () => {
    buscarCapitulos.mockResolvedValue({ ...FRIENDS, total: 0 });
    abrir();
    buscar();
    await waitFor(() => expect(campoTemporadas().value).toBe("1:1-24, 2:25-48, 3:49-73"));
  });
});
