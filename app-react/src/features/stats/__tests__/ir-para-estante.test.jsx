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
  // "acao" é a mesma TAG que "Ação" (lib/tags.js) e não precisa entrar
  // à parte: o filtro de uma já pega a outra. "Action" é outra tag, do
  // mesmo gênero, e essa entra.
  it("as tags diferentes do mesmo gênero entram juntas no filtro", () => {
    const comIngles = [...obras, { id: "4", name: "D", tags: ["Action"], rating: 8 }];
    expect(tagsDoGenero(comIngles, "Ação").sort()).toEqual(["Ação", "Action"].sort());
  });

  it("o gênero fecha as estatísticas e filtra a estante por ele, do zero", () => {
    render(<GenerosCard obras={obras} />);
    fireEvent.click(screen.getAllByRole("button", { name: "Ação" })[0]);
    const s = useStore.getState();
    expect(s.statsAberto).toBe(false);
    expect(s.secao).toBe("lib");
    expect(s.busca).toBe("");
    expect(s.modoTag).toBe("ou");
    expect(s.tagsAtivas).toEqual(["Ação"]);
    const achadas = filtrarObras(obras, { tags: s.tagsAtivas, modoTag: s.modoTag });
    expect(achadas.map((o) => o.id).sort()).toEqual(["1", "2"]);
  });

  // "Ação", "ação" e "acao" já são um filtro só (lib/tags.js). Ligar as
  // grafias, uma depois da outra, desligava na segunda o que a primeira
  // tinha ligado — e a estante abria sem as obras do gênero tocado.
  it("as grafias de uma tag entram uma vez, e a estante traz todas", () => {
    const casos = [
      { id: "1", name: "A", tags: ["Ação"], rating: 9 },
      { id: "2", name: "B", tags: ["ação"], rating: 8 },
      { id: "3", name: "C", tags: ["acao"], rating: 7 },
    ];
    useStore.setState({ obras: casos });
    render(<GenerosCard obras={casos} />);
    fireEvent.click(screen.getAllByRole("button", { name: "Ação" })[0]);
    const { tagsAtivas, modoTag } = useStore.getState();
    expect(tagsAtivas).toHaveLength(1);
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
