import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import GenerosCard from "../GenerosCard";
import NotasCard from "../NotasCard";
import { tagsDoGenero } from "../irParaEstante";
import { filtrarObras } from "../../../lib/filtros";

// ---------- o gráfico vira porta da estante ----------
const obras = [
  { id: "1", name: "A", tags: ["Ação"], rating: 9 },
  { id: "2", name: "B", tags: ["acao"], rating: 10 },
  { id: "3", name: "C", tags: ["drama"], rating: 7 },
];

beforeEach(() =>
  useStore.setState({
    obras,
    statsAberto: true,
    secao: "perfil",
    tagsAtivas: ["velha"],
    notaMin: 0,
    busca: "x",
  })
);
afterEach(cleanup);

describe("tocar no gráfico abre a estante filtrada", () => {
  it("as grafias diferentes do mesmo gênero entram juntas no filtro", () => {
    expect(tagsDoGenero(obras, "Ação").sort()).toEqual(["Ação", "acao"].sort());
  });

  it("o gênero fecha as estatísticas e filtra a estante por ele, do zero", () => {
    render(<GenerosCard obras={obras} />);
    fireEvent.click(screen.getAllByRole("button", { name: "Ação" })[0]);
    const s = useStore.getState();
    expect(s.statsAberto).toBe(false);
    expect(s.secao).toBe("lib");
    expect(s.busca).toBe("");
    expect(s.modoTag).toBe("ou");
    expect([...s.tagsAtivas].sort()).toEqual(["Ação", "acao"].sort());
  });

  // "Ação" e "ação" já são um filtro só (lib/tags.js). Ligar as duas
  // grafias, uma depois da outra, desligava na segunda o que a primeira
  // tinha ligado — e a estante abria sem as obras do gênero tocado.
  it("grafias que só mudam a maiúscula entram uma vez, e a estante traz todas", () => {
    const casos = [
      { id: "1", name: "A", tags: ["Ação"], rating: 9 },
      { id: "2", name: "B", tags: ["ação"], rating: 8 },
      { id: "3", name: "C", tags: ["acao"], rating: 7 },
    ];
    useStore.setState({ obras: casos });
    render(<GenerosCard obras={casos} />);
    fireEvent.click(screen.getAllByRole("button", { name: "Ação" })[0]);
    const { tagsAtivas, modoTag } = useStore.getState();
    expect(tagsAtivas).toHaveLength(2);
    const achadas = filtrarObras(casos, { tags: tagsAtivas, modoTag }).map((o) => o.id);
    expect(achadas.sort()).toEqual(["1", "2", "3"]);
  });

  it("a barra da nota filtra por nota mínima", () => {
    render(<NotasCard obras={obras} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Ver na estante as obras com nota 9 ou mais" })
    );
    expect(useStore.getState().notaMin).toBe(9);
    expect(useStore.getState().tagsAtivas).toEqual([]);
  });
});
