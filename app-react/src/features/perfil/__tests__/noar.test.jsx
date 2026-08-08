import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import NoArCard from "../NoArCard";

const obra = (extra) => ({
  id: Math.random().toString(36).slice(2),
  name: "Obra",
  status: "lendo",
  chapter: 3,
  tags: [],
  tipo: "manga",
  updated_at: "2026-01-01",
  ...extra,
});

const montar = (obras) => {
  useStore.setState({ obras });
  render(<NoArCard />);
};

beforeEach(() => {
  cleanup();
  useStore.setState({ obras: [], formAberto: null });
});

describe("card Em exibição agora", () => {
  it("lista só as obras em lançamento", () => {
    montar([
      obra({ name: "Saindo", pub_status: "lancamento" }),
      obra({ name: "Acabou", pub_status: "finalizada" }),
    ]);
    expect(screen.getByText("Saindo")).toBeTruthy();
    expect(screen.queryByText("Acabou")).toBeNull();
  });

  it("estante toda finalizada mostra o vazio, não uma lista", () => {
    montar([obra({ name: "Acabou", pub_status: "finalizada" })]);
    expect(screen.getByText(/Nenhuma obra sua está em lançamento/i)).toBeTruthy();
  });

  // O default da coluna é 'lancamento' e o app React nunca escreveu nela:
  // sem este aviso, uma estante nunca conferida apareceria inteira aqui
  // com cara de resposta.
  it("avisa quando a lista é só o default da coluna", () => {
    montar([obra({ name: "A" }), obra({ name: "B" })]);
    expect(screen.getByText(/ainda não conferiu/i)).toBeTruthy();
  });

  it("com um valor conferido na estante, o aviso some", () => {
    montar([obra({ name: "A" }), obra({ name: "B", pub_status: "finalizada" })]);
    expect(screen.queryByText(/ainda não conferiu/i)).toBeNull();
    expect(screen.getByText("A")).toBeTruthy();
  });

  it("marca quem tem capítulo esperando", () => {
    montar([
      obra({ name: "Atrás", chapter: 5, last_chapter: 20, pub_status: "lancamento" }),
      obra({ name: "Em dia", chapter: 20, last_chapter: 20, pub_status: "lancamento" }),
    ]);
    expect(screen.getAllByText("atrás")).toHaveLength(1);
  });

  // ---------- "e mais 3 obras." era texto morto ----------
  // Dava para saber que existiam mais três e não dava para vê-las. E
  // cada linha daqui abre o editor da obra, então esconder metade da
  // lista é esconder o atalho.
  it("corta em 8 e oferece o resto", () => {
    montar(
      Array.from({ length: 11 }, (_, i) => obra({ name: `Obra ${i}`, pub_status: "lancamento" }))
    );
    expect(document.querySelectorAll(".noar-item")).toHaveLength(8);
    expect(screen.getByRole("button", { name: /ver mais 3 obras/i })).toBeTruthy();
  });

  it("o botão abre o resto da lista", () => {
    montar(
      Array.from({ length: 11 }, (_, i) => obra({ name: `Obra ${i}`, pub_status: "lancamento" }))
    );
    fireEvent.click(screen.getByRole("button", { name: /ver mais/i }));
    expect(document.querySelectorAll(".noar-item")).toHaveLength(11);
    expect(screen.getByText("Obra 10")).toBeTruthy();
  });

  // Aberta a lista, `resto` é zero — sem o `|| tudo` na condição o botão
  // sumiria e não haveria como fechar de volta.
  it("e fecha de volta", () => {
    montar(
      Array.from({ length: 11 }, (_, i) => obra({ name: `Obra ${i}`, pub_status: "lancamento" }))
    );
    fireEvent.click(screen.getByRole("button", { name: /ver mais/i }));
    const fechar = screen.getByRole("button", { name: /ver menos/i });
    expect(fechar).toBeTruthy();
    fireEvent.click(fechar);
    expect(document.querySelectorAll(".noar-item")).toHaveLength(8);
  });

  it("cabendo tudo, não há botão nenhum", () => {
    montar(
      Array.from({ length: 5 }, (_, i) => obra({ name: `Obra ${i}`, pub_status: "lancamento" }))
    );
    expect(screen.queryByRole("button", { name: /ver mais|ver menos/i })).toBeNull();
  });

  it("uma sobrando fala no singular", () => {
    montar(
      Array.from({ length: 9 }, (_, i) => obra({ name: `Obra ${i}`, pub_status: "lancamento" }))
    );
    expect(screen.getByRole("button", { name: /ver mais 1 obra$/i })).toBeTruthy();
  });

  it("clicar numa obra abre o formulário dela", () => {
    const alvo = obra({ name: "Clicável", pub_status: "lancamento" });
    montar([alvo]);
    fireEvent.click(screen.getByTitle("Editar Clicável"));
    expect(useStore.getState().formAberto?.id).toBe(alvo.id);
  });

  // a unidade muda por tipo: "cap." em mangá, "ep." em anime
  it("usa a unidade do tipo da obra", () => {
    montar([obra({ name: "Anime", tipo: "anime", chapter: 7, pub_status: "lancamento" })]);
    expect(screen.getByText(/ep\. 7/)).toBeTruthy();
  });
});
