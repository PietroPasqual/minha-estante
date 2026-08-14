import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import ObraForm from "../ObraForm";

const buscarCapitulos = vi.fn(async () => null);
vi.mock("../../../services/capitulosService", () => ({
  buscarCapitulos: (...a) => buscarCapitulos(...a),
  buscarSugestoes: vi.fn(async () => []),
}));

const abrir = (tipo) => {
  useStore.setState({
    formAberto: { id: "1", name: "Rick and Morty", tipo, chapter: 1, status: "lendo", tags: [] },
    user: { id: "u1" },
  });
  render(<ObraForm />);
};

beforeEach(() => {
  cleanup();
  buscarCapitulos.mockClear();
  useStore.setState({ formAberto: null });
});

// O botão dizia "Buscar capítulos e capa" em toda obra. Com "Série/TV"
// escolhido e nada sendo encontrado, parecia que a busca ignorava o tipo
// e continuava procurando mangá.
describe("o botão de busca fala a língua do tipo", () => {
  it("mangá pede o capítulo final", () => {
    abrir("manga");
    expect(screen.getByRole("button", { name: /Buscar capítulo final e capa/i })).toBeTruthy();
  });

  it("série pede o episódio final", () => {
    abrir("serie");
    expect(screen.getByRole("button", { name: /Buscar episódio final e capa/i })).toBeTruthy();
  });

  it('filme pede a duração, não "minutos"', () => {
    abrir("filme");
    expect(screen.getByRole("button", { name: /Buscar duração e capa/i })).toBeTruthy();
  });
});

// Antes o aviso pedia desculpa por não existir fonte para série. Agora
// existe (o TMDB), então ele deixou de ser desculpa e virou instrução:
// o TMDB indexa muito pelo título original, e é ali que a segunda
// tentativa costuma acertar.
describe("quando não acha, a mensagem ajuda em vez de pedir desculpa", () => {
  it("série manda tentar pelo título original, citando a base certa", async () => {
    abrir("serie");
    fireEvent.click(screen.getByRole("button", { name: /Buscar episódio final e capa/i }));
    await waitFor(() =>
      expect(screen.getByText(/TMDB, que acha melhor pelo título original/i)).toBeTruthy()
    );
  });

  it("e não repete mais que as bases só cobrem mangá e anime japonês", async () => {
    abrir("filme");
    fireEvent.click(screen.getByRole("button", { name: /Buscar duração e capa/i }));
    await waitFor(() => expect(screen.getByText(/TMDB/i)).toBeTruthy());
    expect(screen.queryByText(/cobrem bem mangá e anime japonês/i)).toBeNull();
  });

  it("mangá mantém a mensagem curta, porque ali a fonte cobre", async () => {
    abrir("manga");
    fireEvent.click(screen.getByRole("button", { name: /Buscar capítulo final e capa/i }));
    await waitFor(() =>
      expect(screen.getByText(/Não encontrei essa obra com certeza/i)).toBeTruthy()
    );
  });

  it("a busca recebe o tipo escolhido", async () => {
    abrir("serie");
    fireEvent.click(screen.getByRole("button", { name: /Buscar episódio final e capa/i }));
    await waitFor(() => expect(buscarCapitulos).toHaveBeenCalled());
    // O tipo é o que este teste guarda; o terceiro argumento é assunto do
    // teste abaixo.
    const [nome, tipo] = buscarCapitulos.mock.calls[0];
    expect([nome, tipo]).toEqual(["Rick and Morty", "serie"]);
  });

  // ---------- e pede a capa, não só a contagem ----------
  // Este botão promete as duas coisas no próprio rótulo. Sem o terceiro
  // argumento, uma linha do catálogo com número e SEM capa era aceita — e
  // aceitar encerra a busca antes da rede, deixando a obra impossível de
  // ilustrar por mais que se aperte. Ver `lerDoCatalogo`.
  it("e pede a capa junto, não só a contagem", async () => {
    abrir("serie");
    fireEvent.click(screen.getByRole("button", { name: /Buscar episódio final e capa/i }));
    await waitFor(() => expect(buscarCapitulos).toHaveBeenCalled());
    expect(buscarCapitulos.mock.calls[0][2], "o botão parou de pedir a capa").toBe(true);
  });
});

// ---------- posição x total ----------
// `unidadeLonga` e `rotuloTotal` eram a mesma palavra, e para filme isso
// saía errado nos dois sentidos: o botão pedia "minutos" e o campo do fim
// dizia "Minuto final". A duração de um filme não é um minuto.
describe("o campo do total fala do TODO, não da posição", () => {
  it("filme: o total é a Duração, a posição continua em minutos", () => {
    abrir("filme");
    fireEvent.click(screen.getByText(/Mais detalhes/i));
    expect(screen.getByLabelText(/^Duração/)).toBeTruthy();
    // e o campo de onde você parou continua sendo o minuto
    expect(screen.getByLabelText(/Minuto atual/i)).toBeTruthy();
    expect(screen.queryByLabelText(/Minuto final/i)).toBeNull();
  });

  it("mangá: capítulo final e capítulo atual", () => {
    abrir("manga");
    fireEvent.click(screen.getByText(/Mais detalhes/i));
    expect(screen.getByLabelText(/^Capítulo final/)).toBeTruthy();
    expect(screen.getByLabelText(/Capítulo atual/i)).toBeTruthy();
  });

  // O botão diz exatamente o nome do campo que ele preenche — antes ele
  // dizia "capítulos" e preenchia um campo chamado "Capítulo final".
  it("o botão nomeia o campo que preenche", () => {
    abrir("filme");
    expect(screen.getByRole("button", { name: /Buscar duração e capa/i })).toBeTruthy();
    fireEvent.click(screen.getByText(/Mais detalhes/i));
    expect(screen.getByLabelText(/^Duração/)).toBeTruthy();
  });
});

// A mensagem de "não encontrei" citava o campo com artigo ("preencha o
// minuto final"), e nenhum artigo serve para os dois: é "o capítulo
// final" e "a duração". Citar o campo entre aspas resolve a concordância
// e ainda diz para onde ir.
//
// Só mangá e livro chegam nesta mensagem: série, dorama e filme caem no
// ramo do TMDB logo acima (FONTE_TMDB no ObraForm), que tem texto
// próprio. A primeira versão deste bloco tinha um teste "filme cita a
// Duração" que conferia só a palavra TMDB — ou seja, não testava a
// concordância nem o campo citado. Ele saiu.
describe("a mensagem de não-encontrado aponta o campo", () => {
  it("mangá cita o Capítulo final, entre aspas", async () => {
    abrir("manga");
    fireEvent.click(screen.getByRole("button", { name: /Buscar capítulo final e capa/i }));
    await waitFor(() => expect(screen.getByText(/"Capítulo final"/)).toBeTruthy());
  });

  it("e não usa artigo, que não serviria para os dois gêneros", async () => {
    abrir("manga");
    fireEvent.click(screen.getByRole("button", { name: /Buscar capítulo final e capa/i }));
    await waitFor(() => expect(screen.getByText(/"Capítulo final"/)).toBeTruthy());
    expect(screen.queryByText(/preencha o capítulo final/i)).toBeNull();
  });
});
