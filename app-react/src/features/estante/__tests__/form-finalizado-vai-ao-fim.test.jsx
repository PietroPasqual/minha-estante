import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";

vi.mock("../../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../../../services/capitulosService", () => ({
  buscarCapitulos: vi.fn(async () => null),
  buscarSugestoes: vi.fn(async () => []),
}));
vi.mock("../../../services/capaService", () => ({ enviarCapa: vi.fn() }));

import { useStore } from "../../../store/useStore";
import ObraForm from "../ObraForm";

const campo = () => document.getElementById("f-chap");
const chip = (nome) => screen.getByRole("button", { name: new RegExp(nome, "i") });

const abrir = (obra) => {
  useStore.setState({ user: { id: "u1" }, obras: [obra], toast: null, formAberto: obra });
  return render(<ObraForm />);
};

const obra = (p = {}) => ({
  id: "o1",
  name: "Berserk",
  tipo: "manga",
  status: "lendo",
  chapter: 1,
  last_chapter: 357,
  tags: [],
  ...p,
});

afterEach(cleanup);
beforeEach(() => localStorage.clear());

// ---------- aqui o número MUDA NA TELA, e não escondido ----------
// O card e o lote saltam o progresso na gravação, com Desfazer — lá a
// pessoa não vê o número antes de ele mudar. No formulário ela vê: o
// campo do capítulo está a poucos centímetros do chip.
//
// Então o certo não é saltar escondido no salvamento. É preencher o
// campo na hora do clique: a pessoa vê 1 virar 357 antes de salvar, pode
// corrigir por cima, e o Cancelar é o desfazer.
describe("o chip Finalizado no formulário", () => {
  it("leva o campo do capítulo até o total, na hora", () => {
    abrir(obra());
    expect(campo().value).toBe("1");

    fireEvent.click(chip("Finalizado"));
    expect(campo().value).toBe("357");
  });

  // O campo continua editável: o salto é uma sugestão visível, não uma
  // imposição. É isso que dispensa toast e janela de 5 segundos.
  it("e o número continua editável por cima", () => {
    abrir(obra());
    fireEvent.click(chip("Finalizado"));
    fireEvent.change(campo(), { target: { value: "300" } });
    expect(campo().value).toBe("300");
  });

  // O total sai do CAMPO e não do gravado, porque este formulário é onde
  // se corrige "o mangá tem 151 e não 150" — e o número novo tem de
  // valer já, sem salvar e reabrir.
  it("usa o total que está no campo, não o gravado", () => {
    abrir(obra({ last_chapter: 150 }));
    const total = document.getElementById("f-ultimo") || screen.getByDisplayValue("150");
    fireEvent.change(total, { target: { value: "151" } });
    fireEvent.click(chip("Finalizado"));
    expect(campo().value).toBe("151");
  });

  it("sem total conhecido, não mexe no campo", () => {
    abrir(obra({ last_chapter: null, chapter: 42 }));
    fireEvent.click(chip("Finalizado"));
    expect(campo().value).toBe("42");
  });

  it("e não rebaixa quem está acima do total", () => {
    abrir(obra({ chapter: 210, last_chapter: 206 }));
    fireEvent.click(chip("Finalizado"));
    expect(campo().value).toBe("210");
  });

  // Os outros chips não têm nada a ver com isto.
  it("nenhum outro chip mexe no capítulo", () => {
    abrir(obra());
    fireEvent.click(chip("Em pausa"));
    expect(campo().value).toBe("1");
  });
});
