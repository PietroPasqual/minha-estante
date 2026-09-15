import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const buscarSugestoes = vi.fn(async () => []);
const vincular = vi.fn(async () => null);
vi.mock("../../../services/capitulosService", () => ({
  buscarCapitulos: vi.fn(async () => null),
  buscarVolumes: vi.fn(async () => null),
  buscarSugestoes: (...a) => buscarSugestoes(...a),
  esperaDoAniList: () => 0,
}));
vi.mock("../../../services/midiasService", () => ({ vincular: (...a) => vincular(...a) }));
vi.mock("../../../services/buscaCompartilhadaService", () => ({ registrarEscolha: vi.fn() }));
vi.mock("../../../services/capaService", () => ({ enviarCapa: vi.fn() }));

import { _reiniciar } from "../../../lib/armazenamento";
import { useStore } from "../../../store/useStore";
import ObraForm from "../ObraForm";

const salvarObra = vi.fn(async () => true);
const tipo = (nome) => screen.getByRole("button", { name: new RegExp(nome, "i") });
const mapa = () => screen.getByLabelText(/^(Volumes|Temporadas)/);

beforeEach(() => {
  cleanup();
  localStorage.clear();
  _reiniciar();
  salvarObra.mockClear();
  // `mockReset` nos dois que recebem resposta por teste: `mockClear`
  // deixaria a fila de respostas para o teste seguinte consumir.
  buscarSugestoes.mockReset();
  buscarSugestoes.mockResolvedValue([]);
  vincular.mockReset();
  vincular.mockResolvedValue(null);
  window.matchMedia = (q) => ({
    matches: false,
    media: q,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  });
  useStore.setState({ formAberto: { tipo: "serie" }, user: { id: "u1" }, toast: null, salvarObra });
});

afterEach(cleanup);

// ---------- o campo do tipo ANTERIOR ----------
// O campo Temporada some da tela quando o tipo não tem temporada — mas o
// número continuava no estado, e o `enviar` gravava temporada 2 num
// filme: invisível para quem cadastrou, e bem visível para tudo que lê a
// coluna depois. O mapa tem o defeito irmão: o mesmo texto quer dizer
// temporada numa série e volume num mangá.
describe("trocar o tipo não carrega o campo do tipo anterior", () => {
  it("o número da temporada não fica escondido num filme", async () => {
    render(<ObraForm />);
    fireEvent.change(screen.getByLabelText("Nome *"), { target: { value: "Vingadores" } });
    fireEvent.change(screen.getByLabelText("Temporada"), { target: { value: "2" } });

    fireEvent.click(tipo("filme"));
    expect(screen.queryByLabelText("Temporada")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Adicionar" }));
    await waitFor(() => expect(salvarObra).toHaveBeenCalled());
    expect(salvarObra.mock.calls[0][0].temporada).toBe(null);
  });

  it("o mapa de temporadas não vira mapa de volumes ao virar mangá", () => {
    render(<ObraForm />);
    fireEvent.change(mapa(), { target: { value: "1:1-12, 2:13-24" } });

    fireEvent.click(tipo("mangá"));

    expect(mapa().value).toBe("");
  });

  // No filme o campo nem existe (é o teste mais abaixo), então quem
  // responde se o mapa foi mesmo APAGADO — e não só escondido — é a volta
  // para um tipo que o mostra.
  it("o mapa também não sobrevive à troca para filme", () => {
    render(<ObraForm />);
    fireEvent.change(mapa(), { target: { value: "1:1-12" } });

    fireEvent.click(tipo("filme"));
    fireEvent.click(tipo("mangá"));

    expect(mapa().value).toBe("");
  });

  // Dentro da mesma família o mapa continua querendo dizer o mesmo, e
  // apagá-lo seria jogar fora trabalho de quem só corrigiu a mídia.
  it("série para anime mantém o mapa: os dois contam temporada", () => {
    render(<ObraForm />);
    fireEvent.change(mapa(), { target: { value: "1:1-12, 2:13-24" } });

    fireEvent.click(tipo("anime"));

    expect(mapa().value).toBe("1:1-12, 2:13-24");
  });

  // ---------- e o campo que a mídia não tem some ----------
  // O mapa pedia "1:1-4, 2:5-10" de um filme, que não tem volume nem
  // temporada: conta-se em minutos. A regra é a mesma `familiaDoMapa` que
  // decide a limpeza — quem trouxer um tipo novo sem partes ganha o
  // mesmo tratamento sem mexer no JSX.
  it("o filme não mostra campo de volumes nem de temporadas", () => {
    render(<ObraForm />);
    expect(screen.getByLabelText(/^Temporadas/)).toBeTruthy();

    fireEvent.click(tipo("filme"));

    expect(screen.queryByLabelText(/^Volumes/)).toBeNull();
    expect(screen.queryByLabelText(/^Temporadas/)).toBeNull();
  });

  it("mangá e livro continuam com o campo: volume é coisa deles", () => {
    render(<ObraForm />);
    for (const t of ["mangá", "livro"]) {
      fireEvent.click(tipo(t));
      expect(screen.getByLabelText(/^Volumes/)).toBeTruthy();
    }
  });

  // Esconder é decisão de TELA. Apagar o que já está gravado seria
  // decisão sobre o dado de alguém: um filme cadastrado antes desta regra
  // perderia o mapa em silêncio ao editar qualquer outro campo.
  it("filme que já tinha mapa gravado não o perde ao ser editado", async () => {
    useStore.setState({
      formAberto: {
        id: "o1",
        name: "Vingadores",
        tipo: "filme",
        chapter: 81,
        status: "lendo",
        tags: [],
        volumes: [{ v: 1, de: 1, ate: 30 }],
      },
    });
    render(<ObraForm />);
    expect(screen.queryByLabelText(/^Volumes/)).toBeNull();

    fireEvent.change(screen.getByLabelText("Nome *"), {
      target: { value: "Vingadores: Ultimato" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));

    await waitFor(() => expect(salvarObra).toHaveBeenCalled());
    expect(salvarObra.mock.calls[0][0].volumes).toEqual([{ v: 1, de: 1, ate: 30 }]);
  });

  // O vínculo aponta para uma LINHA do catálogo, e a linha tem tipo
  // próprio (o `p_tipo` da `vincular_midia`). Mantido depois da troca,
  // ele penduraria a obra nova no registro do mangá de mesmo nome — e é
  // dele que saem a nota da comunidade e a comparação da trilha.
  it("o vínculo com o catálogo não segue para o tipo novo", async () => {
    useStore.setState({ formAberto: { tipo: "manga" } });
    vincular.mockResolvedValue("uuid-do-manga");
    buscarSugestoes.mockResolvedValue([
      { id: "1", titulo: "Chainsaw Man", total: 97, ids: { anilist: "105778" } },
    ]);
    render(<ObraForm />);
    fireEvent.change(screen.getByLabelText("Nome *"), { target: { value: "Chainsaw Man" } });
    // 600ms de espera antes de ir à rede: o padrão de 1s do waitFor fica
    // apertado demais para caber a busca depois disso.
    await waitFor(() => expect(document.querySelector(".sug-item")).toBeTruthy(), {
      timeout: 3000,
    });
    fireEvent.click(document.querySelector(".sug-item"));
    await waitFor(() => expect(vincular).toHaveBeenCalled());

    fireEvent.click(tipo("anime"));

    fireEvent.click(screen.getByRole("button", { name: "Adicionar" }));
    await waitFor(() => expect(salvarObra).toHaveBeenCalled());
    // Ausente, e não nulo: mandar a coluna sem o SQL rodado faria o
    // PostgREST recusar o salvamento inteiro (ver `enviar`).
    expect("midia_id" in salvarObra.mock.calls[0][0]).toBe(false);
  });

  // O que é da OBRA, e não do tipo, fica: quem troca de chip está
  // corrigindo a mídia, não recomeçando o cadastro.
  it("nome, link, capa, nota e total continuam onde estavam", () => {
    render(<ObraForm />);
    fireEvent.change(screen.getByLabelText("Nome *"), { target: { value: "Frieren" } });
    fireEvent.change(screen.getByLabelText("Link do site"), { target: { value: "https://x" } });
    fireEvent.change(screen.getByLabelText("Capa (URL)"), { target: { value: "https://c.jpg" } });
    fireEvent.change(screen.getByLabelText(/^Episódio final/), { target: { value: "28" } });

    fireEvent.click(tipo("anime"));

    expect(screen.getByLabelText("Nome *").value).toBe("Frieren");
    expect(screen.getByLabelText("Link do site").value).toBe("https://x");
    expect(screen.getByLabelText("Capa (URL)").value).toBe("https://c.jpg");
    expect(screen.getByLabelText(/^Episódio final/).value).toBe("28");
  });
});
