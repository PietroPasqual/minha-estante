import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

vi.mock("../../../hooks/useSugestoes", () => ({
  useSugestoes: () => ({
    sugestoes: [],
    buscando: false,
    espera: 0,
    vazio: false,
    falhou: false,
    limpar: vi.fn(),
  }),
}));

vi.mock("../../../services/midiasService", () => ({
  vincular: vi.fn(() => Promise.resolve(null)),
}));

vi.mock("../../../services/buscaCompartilhadaService", () => ({
  registrarEscolha: vi.fn(),
}));

import { useStore } from "../../../store/useStore";
import { chaveRascunhoObra, salvarRascunhoObra } from "../../../lib/rascunhoObra";
import ObraForm from "../ObraForm";

const OBRAS_BASE = [
  {
    id: "1",
    name: "Solo Leveling",
    tipo: "manga",
    status: "lendo",
    chapter: 10,
    tags: ["ação", "fantasia"],
  },
  {
    id: "2",
    name: "Frieren",
    tipo: "anime",
    status: "finalizado",
    chapter: 28,
    last_chapter: 28,
    volumes: [{ v: 1, de: 1, ate: 28 }],
    tags: ["fantasia", "drama"],
  },
];

function montar(formAberto = {}, obras = OBRAS_BASE) {
  const abrirForm = vi.fn();
  useStore.setState({
    user: { id: "u1" },
    obras,
    colecoes: [],
    formAberto,
    abrirForm,
    fecharForm: vi.fn(),
    salvarObra: vi.fn(() => Promise.resolve(true)),
    mostrarToast: vi.fn(),
    fecharToast: vi.fn(),
    carregarPastas: vi.fn(() => Promise.resolve(true)),
  });
  return { ...render(<ObraForm />), abrirForm };
}

describe("ObraForm — melhorias alinhadas ao app mobile", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("avisa sobre obra duplicada (mesmo nome e tipo), oferece Abrir e Adicionar mesmo assim", () => {
    const { abrirForm } = montar({});
    fireEvent.change(screen.getByLabelText(/Nome/i), { target: { value: "solo leveling" } });
    expect(screen.getByRole("alert").textContent).toContain("Solo Leveling");
    expect(screen.getByRole("button", { name: "Adicionar mesmo assim" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Abrir" }));
    expect(abrirForm).toHaveBeenCalledWith(OBRAS_BASE[0]);

    // Outro tipo não é duplicata (ex.: Anime vs Mangá)
    fireEvent.click(screen.getByRole("button", { name: /Anime/i }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("button", { name: "Adicionar" })).toBeTruthy();
  });

  it("oferece Suas tags da estante, mostra prévia #tag e conta campos em Mais detalhes", () => {
    montar({});
    expect(screen.getByText("Suas tags:")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "+ fantasia" }));
    expect(screen.getByText("#fantasia")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Mais detalhes \(1 preenchido\)/i })).toBeTruthy();
  });

  it("exibe aviso explícito quando um rascunho salvo é restaurado", () => {
    const chave = chaveRascunhoObra("u1", {});
    salvarRascunhoObra(chave, {
      tipo: "manga",
      nome: "Vagabond",
      link: "",
      chap: 5,
      status: "lendo",
      fav: false,
      capa: "",
      nota: "",
      tags: "",
      pasta: "",
      primeiro: "",
      ultimo: "",
      temporada: "",
      pub: "lancamento",
      volumes: "",
      notas: "",
      notasPublicas: false,
      midiaId: null,
    });

    montar({});
    expect(screen.getByText("Voltei o que você tinha começado.")).toBeTruthy();
  });

  it("trava o capítulo atual e oculta atalhos Terminei ao editar obra finalizada", () => {
    montar(OBRAS_BASE[1]);
    expect(screen.getByLabelText(/Episódio atual/i).disabled).toBe(true);
    expect(screen.getByText(/Obra finalizada: para voltar a ver/i)).toBeTruthy();
    expect(screen.queryByText(/Terminei a temporada:/i)).toBeNull();
  });
});
