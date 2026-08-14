import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import CapasCard from "../CapasCard";

const obra = (id, cover_url = null, tipo = "manga") => ({
  id,
  name: "Obra " + id,
  tipo,
  status: "lendo",
  tags: [],
  cover_url,
});

const preencherCapas = vi.fn();
const pararDePreencherCapas = vi.fn();

const montar = (extra = {}) => {
  useStore.setState({
    obras: [],
    preenchendoCapas: null,
    pararCapas: false,
    preencherCapas,
    pararDePreencherCapas,
    ...extra,
  });
  return render(<CapasCard />);
};

beforeEach(() => {
  cleanup();
  preencherCapas.mockClear();
  pararDePreencherCapas.mockClear();
});

describe("o cartão de capas em Configurações", () => {
  it("conta quantas obras estão sem capa", () => {
    montar({ obras: [obra("a"), obra("b", "tem.jpg"), obra("c")] });
    expect(screen.getByText(/2 obras/)).toBeTruthy();
  });

  it("diz de que tipos são, para calibrar a expectativa", () => {
    montar({ obras: [obra("a"), obra("b"), obra("c", null, "livro")] });
    // mangá primeiro por ser o mais numeroso
    expect(screen.getByText(/2 de Mangá\/Manhwa, 1 de Livro/)).toBeTruthy();
  });

  // 350ms por obra é a pausa que o serviço faz para não esbarrar no
  // limite das APIs. Quem aperta sem saber que são minutos acha que
  // travou.
  it("avisa quanto tempo vai levar", () => {
    montar({ obras: Array.from({ length: 700 }, (_, i) => obra("o" + i)) });
    expect(screen.getByText(/cerca de 5 minutos/)).toBeTruthy();
  });

  it("dispara o lote no toque", () => {
    montar({ obras: [obra("a")] });
    fireEvent.click(screen.getByRole("button", { name: /Procurar capas/ }));
    expect(preencherCapas).toHaveBeenCalledTimes(1);
  });

  it("sem obra faltando, o botão não pode ser apertado", () => {
    montar({ obras: [obra("a", "tem.jpg")] });
    expect(screen.getByRole("button", { name: /Procurar capas/ }).disabled).toBe(true);
    expect(screen.getByText(/já têm capa/)).toBeTruthy();
  });

  // ---------- durante o lote ----------
  it("mostra o progresso e a obra da vez", () => {
    montar({
      obras: [obra("a")],
      preenchendoCapas: { feitas: 40, total: 700, nome: "Berserk" },
    });
    expect(screen.getByText("40 de 700")).toBeTruthy();
    expect(screen.getByText("Berserk")).toBeTruthy();
  });

  it("o botão vira Parar enquanto roda", () => {
    montar({ obras: [obra("a")], preenchendoCapas: { feitas: 1, total: 9, nome: "x" } });
    expect(screen.queryByRole("button", { name: /Procurar capas/ })).toBe(null);
    fireEvent.click(screen.getByRole("button", { name: "Parar" }));
    expect(pararDePreencherCapas).toHaveBeenCalledTimes(1);
  });

  // Parar assusta menos quando se sabe que nada se perde — e é verdade:
  // o store grava o que achou até ali.
  it("promete que o que já foi achado fica salvo", () => {
    montar({ obras: [obra("a")], preenchendoCapas: { feitas: 1, total: 9, nome: "x" } });
    expect(screen.getByText(/são salvas mesmo se você parar/)).toBeTruthy();
  });

  it("depois de pedir para parar, o botão não aceita segundo toque", () => {
    montar({
      obras: [obra("a")],
      preenchendoCapas: { feitas: 1, total: 9, nome: "x" },
      pararCapas: true,
    });
    expect(screen.getByRole("button", { name: /Parando/ }).disabled).toBe(true);
  });
});
