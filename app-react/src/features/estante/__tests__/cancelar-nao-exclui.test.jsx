import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";

// a fábrica é içada para o topo do arquivo, então não pode fechar sobre
// nenhuma variável daqui — o mock é pego depois, pelo import
vi.mock("../../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));

import * as estante from "../../../services/estanteService";
import { useStore } from "../../../store/useStore";
import BarraSelecao from "../BarraSelecao";
import { cssDaEstante } from "../../../styles/__tests__/folhas.js";

// A `.sel-fechar` é da barra de seleção, e a barra de seleção tem folha
// própria desde o M11 — ler só o `index.css` diria que a regra sumiu.
const css = cssDaEstante();

const obra = (id) => ({
  id,
  name: "Obra " + id,
  chapter: 1,
  status: "lendo",
  tags: [],
  updated_at: "2026-01-01T12:00:00.000Z",
});

beforeEach(() => {
  estante.removerObra.mockClear();
  useStore.setState({
    obras: [obra("a"), obra("b"), obra("c")],
    user: { id: "u1" },
    selecionadas: ["a", "b"],
  });
});
afterEach(cleanup);

// ---------- o ✕ vermelho que parecia excluir ----------
// O usuário: "não dá aviso caso eu clique em excluir". Exclusão em lote
// não existe em lugar nenhum do app — o botão limpa a seleção e pronto.
//
// Mas ele era um ✕ SEM RÓTULO, pintado de `--red`, no fim de uma fileira
// de sete ações. O `aria-label` dizia "Cancelar seleção", e isso só
// chega a quem usa leitor de tela; para quem enxerga, era um X vermelho
// ao lado de "Arquivar".
//
// Não faltava aviso: faltava o botão parar de mentir.
describe("o botão de sair da seleção não destrói nada", () => {
  it("diz o que faz, por escrito", () => {
    render(<BarraSelecao />);
    const botao = document.querySelector(".sel-fechar");
    // o nome tem de estar no TEXTO, não só no aria-label: quem enxerga
    // não lê atributo
    expect(botao.textContent).toMatch(/cancelar/i);
    expect(screen.getByRole("button", { name: /cancelar/i })).toBe(botao);
  });

  // A prova de que a leitura do usuário estava errada — e a garantia de
  // que continue errada. Se algum dia este botão passar a excluir, é
  // aqui que vai aparecer.
  it("clicar só limpa a seleção — nenhuma obra sai", () => {
    render(<BarraSelecao />);
    fireEvent.click(document.querySelector(".sel-fechar"));
    expect(useStore.getState().selecionadas).toEqual([]);
    expect(useStore.getState().obras.map((o) => o.id)).toEqual(["a", "b", "c"]);
    expect(estante.removerObra).not.toHaveBeenCalled();
  });

  // E nenhum OUTRO botão da barra exclui: o usuário procurou exclusão em
  // lote e achou que tinha encontrado. Se um dia ela existir de verdade,
  // este teste cai — e quem a escrever terá de decidir conscientemente
  // sobre o aviso que faltava.
  it("nenhum botão da barra remove obra", () => {
    render(<BarraSelecao />);
    const botoes = document.querySelectorAll(".barra-selecao button");
    // sem isto o teste passaria com zero botões encontrados — que é
    // exatamente o que aconteceria se a classe da barra mudasse de nome.
    // Dez: os cinco status (Dropado entrou em status-dropado.sql), ★,
    // Pasta…, #Tag…, Arquivar e Cancelar. Pasta e #Tag só abrem o campo
    // de organizar — nenhum dos dez remove obra.
    expect(botoes, "a barra não tem botão nenhum: o seletor está errado").toHaveLength(10);
    for (const b of botoes) fireEvent.click(b);
    expect(estante.removerObra).not.toHaveBeenCalled();
    expect(useStore.getState().obras).toHaveLength(3);
  });

  // ---------- a cor é metade da mentira ----------
  // `.sel-fechar` copiava o `.con-btn.no`, o "não" dos diálogos de
  // confirmação. Num par sim/não o vermelho faz sentido; numa fileira de
  // AÇÕES ele vira "isto apaga". Medido no Chromium com o DOM real:
  // contraste 7.0 no escuro e 7.87 no claro, contra o mínimo de 4.5 —
  // trocar por cinza não custou legibilidade.
  it("não usa a cor de destruir", () => {
    const i = css.indexOf(".sel-fechar {");
    expect(i, ".sel-fechar sumiu do CSS").toBeGreaterThan(-1);
    const corpo = css.slice(i, css.indexOf("}", i));
    expect(corpo, "o botão de cancelar voltou a ser vermelho").not.toContain("--red");
  });
});
