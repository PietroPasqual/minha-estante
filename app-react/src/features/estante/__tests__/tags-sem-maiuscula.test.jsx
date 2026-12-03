import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import FiltrosCamada from "../FiltrosCamada";
import ObraForm from "../ObraForm";
import { filtrarObras } from "../../../lib/filtros";

vi.mock("../../../services/capitulosService", () => ({
  buscarCapitulos: vi.fn(async () => null),
  buscarVolumes: vi.fn(async () => null),
  buscarSugestoes: vi.fn(async () => []),
  esperaDoAniList: vi.fn(() => 0),
}));
vi.mock("../../../services/midiasService", () => ({ vincular: vi.fn(async () => null) }));

// ---------- "Drama", "drama" e "DRAMA" são um filtro só ----------
// A importação traz gênero com maiúscula, a sugestão do catálogo também,
// e quem digita escreve em minúscula. O filtro já casava as grafias, mas
// o painel montava um chip por grafia: numa estante importada, a mesma
// tag aparecia repetida até o painel virar uma parede.
const obras = [
  { id: "1", name: "A", tipo: "manga", status: "lendo", tags: ["drama", "ficção"] },
  { id: "2", name: "B", tipo: "manga", status: "lendo", tags: ["drama", "seinen"] },
  { id: "3", name: "C", tipo: "manga", status: "lendo", tags: ["Drama"] },
  { id: "4", name: "D", tipo: "manga", status: "lendo", tags: ["DRAMA", "Seinen", "Ficcao"] },
];

const chips = () =>
  [...document.querySelectorAll(".filtro-tags .tagchip")].map((n) => n.textContent);

beforeEach(() => {
  cleanup();
  useStore.setState({ obras, tagsAtivas: [], modoTag: "e", formAberto: null });
});

describe("o painel de filtros tem um chip por tag, não por grafia", () => {
  it("as grafias viram um chip, na que a maioria das obras usa", () => {
    render(<FiltrosCamada onFechar={() => {}} />);
    // "drama" em duas obras contra uma de cada outra grafia; "ficção" e
    // "Ficcao" empatam, e no empate o acento ganha; "seinen" e "Seinen"
    // empatam também, e aí fica a primeira em ordem alfabética
    expect(chips()).toEqual(["#drama", "#ficção", "#seinen"]);
  });

  it("o chip acende com a tag ligada pelo card, em outra grafia, e desliga", () => {
    // o chip do card liga a grafia DAQUELA obra
    useStore.getState().alternarTag("DRAMA");
    render(<FiltrosCamada onFechar={() => {}} />);
    const drama = screen.getByRole("button", { name: "#drama" });
    expect(drama.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(drama);
    expect(useStore.getState().tagsAtivas, "a outra grafia desliga o mesmo filtro").toEqual([]);
  });

  it("ligar a mesma tag em duas grafias não vira dois filtros", () => {
    useStore.getState().alternarTag("Drama");
    useStore.getState().alternarTag("Seinen");
    useStore.getState().alternarTag("seinen");
    expect(useStore.getState().tagsAtivas).toEqual(["Drama"]);
  });

  it("e o filtro traz as obras de todas as grafias", () => {
    const achadas = filtrarObras(obras, { tags: ["Drama"] }).map((o) => o.id);
    expect(achadas.sort()).toEqual(["1", "2", "3", "4"]);
  });
});

// ---------- a tag nova entra na grafia da estante ----------
// Juntar só na tela deixaria o banco crescendo torto: cada "Drama"
// aceito da sugestão ao lado de trinta "drama" digitados é mais uma
// grafia para a próxima tela que esquecer de agrupar.
describe("o formulário grava a tag nova como a estante já escreve", () => {
  const salvarObra = vi.fn(async () => {});
  const abrir = (formAberto) => {
    salvarObra.mockClear();
    useStore.setState({ formAberto, user: { id: "u1" }, salvarObra });
    render(<ObraForm />);
    fireEvent.click(screen.getByText(/Mais detalhes/i));
  };
  const salvar = async () => {
    fireEvent.click(screen.getByRole("button", { name: /Salvar|Adicionar/i }));
    await waitFor(() => expect(salvarObra).toHaveBeenCalled());
    return salvarObra.mock.calls[0][0].tags;
  };

  it("obra nova: 'Drama' vira 'drama'; tag que a estante não tem fica como veio", async () => {
    abrir({ name: "Nova", tipo: "manga" });
    fireEvent.change(screen.getByLabelText(/Tags/i), { target: { value: "Drama, Isekai" } });
    expect(await salvar()).toEqual(["drama", "Isekai"]);
  });

  it("a mesma tag digitada duas vezes, em grafias diferentes, entra uma vez", async () => {
    abrir({ name: "Nova", tipo: "manga" });
    fireEvent.change(screen.getByLabelText(/Tags/i), { target: { value: "Romance, romance" } });
    expect(await salvar()).toEqual(["Romance"]);
  });

  // As conquistas contam a grafia crua ("Use 15 tags diferentes"), e lá
  // a regra é que conquista aberta não fecha: tag gravada não é reescrita.
  it("a grafia que a obra já tinha não é mexida", async () => {
    abrir(obras[2]); // a obra "C", com "Drama"
    fireEvent.change(screen.getByLabelText(/Tags/i), { target: { value: "Drama, SEINEN" } });
    expect(await salvar()).toEqual(["Drama", "seinen"]);
  });
});
