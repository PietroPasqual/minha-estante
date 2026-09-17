import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, waitFor } from "@testing-library/react";

const estatisticasDe = vi.hoisted(() => vi.fn(async () => null));
vi.mock("../../../services/socialService", () => ({
  estatisticasDe: (...a) => estatisticasDe(...a),
}));

import MaratonaCard from "../MaratonaCard";
import { OCULTOS } from "../modulos";
import { esquecerEstatisticas } from "../../../hooks/useEstatisticas";

// ---------- A maior maratona ----------
// Quem conta é o banco, dos DOIS lados: o app só guarda seis meses de
// leituras, e uma conta local mostraria ao dono um número menor do que o
// perfil dele mostra aos outros. A conta local é a queda para o banco
// que ainda não tem a função.

const em = (ano, mes, dia, hora) => new Date(ano, mes - 1, dia, hora).toISOString();

const LEITURAS = [
  { obra_id: "o1", delta: 30, created_at: em(2026, 1, 4, 12) },
  { obra_id: "o2", delta: 12, created_at: em(2026, 1, 4, 18) },
  { obra_id: "o1", delta: 2, created_at: em(2026, 1, 9, 12) },
];
const OBRAS = [
  { id: "o1", name: "Berserk", cover_url: null },
  { id: "o2", name: "Vinland Saga", cover_url: null },
];

const montar = (props = {}) =>
  render(<MaratonaCard dono="eu" obras={OBRAS} leituras={LEITURAS} ordem={null} {...props} />);

beforeEach(() => {
  vi.clearAllMocks();
  estatisticasDe.mockResolvedValue(null);
  // ---------- o cache do hook é estado de MÓDULO ----------
  // O `useEstatisticas` guarda a promessa por pessoa para o perfil não
  // pedir a mesma RPC três vezes (Hero, nível e esta vitrine). Isso
  // atravessa testes: sem esta linha, o segundo `it` recebe a resposta
  // que o primeiro pediu e o `toHaveBeenCalled` falha sem que nada
  // esteja errado no componente.
  esquecerEstatisticas();
});
afterEach(cleanup);

describe("com a resposta do banco", () => {
  beforeEach(() => {
    estatisticasDe.mockResolvedValue({
      totalCapitulos: 900,
      totalEpisodios: 10,
      maiorMaratona: 312,
      maiorMaratonaDia: "2026-01-04",
    });
  });

  it("mostra o número do banco e o dia por extenso", async () => {
    montar();
    await waitFor(() => expect(screen.getByText("312")).toBeTruthy());
    expect(screen.getByText("4 de janeiro de 2026")).toBeTruthy();
  });

  // O número do banco é o que os outros veem; a conta local é menor
  // porque só enxerga seis meses. Deixá-la aparecer por cima faria o
  // mesmo dado ter dois valores.
  it("o número do banco vence a conta local", async () => {
    montar();
    await waitFor(() => expect(screen.getByText("312")).toBeTruthy());
    expect(screen.queryByText("42")).toBe(null);
    expect(screen.queryByText(/últimos seis meses/)).toBe(null);
  });

  // A RPC devolve dia e total, e mais nada: `leituras` é privado. Quem
  // tem a lista na mão é o dono.
  it("as obras do dia saem das leituras de quem é dono", async () => {
    montar();
    await waitFor(() => expect(screen.getByText("312")).toBeTruthy());
    expect(screen.getByText("Berserk")).toBeTruthy();
    expect(screen.getByText("Vinland Saga")).toBeTruthy();
  });

  it("quem visita vê o número sem a lista de obras", async () => {
    const { container } = montar({ leituras: [] });
    await waitFor(() => expect(screen.getByText("312")).toBeTruthy());
    expect(container.querySelector(".maratona-obras")).toBe(null);
  });
});

describe("sem a resposta do banco", () => {
  it("o dono cai na conta local, e a tela diz a janela", async () => {
    montar();
    await waitFor(() => expect(screen.getByText("42")).toBeTruthy());
    expect(screen.getByText("4 de janeiro de 2026")).toBeTruthy();
    expect(screen.getByText(/últimos seis meses/)).toBeTruthy();
  });

  it("quem visita não vê bloco nenhum", async () => {
    montar({ leituras: [] });
    await waitFor(() => expect(estatisticasDe).toHaveBeenCalled());
    expect(screen.queryByRole("heading", { name: "Maior maratona" })).toBe(null);
  });

  // Não conseguir o número não pode derrubar o perfil.
  it("erro de rede some em silêncio", async () => {
    estatisticasDe.mockRejectedValue(new Error("boom"));
    montar({ leituras: [] });
    await waitFor(() => expect(estatisticasDe).toHaveBeenCalled());
    expect(screen.queryByRole("heading", { name: "Maior maratona" })).toBe(null);
  });
});

describe("quando o bloco não existe", () => {
  it("quem nunca marcou capítulo", async () => {
    estatisticasDe.mockResolvedValue({
      totalCapitulos: 0,
      totalEpisodios: 0,
      maiorMaratona: 0,
      maiorMaratonaDia: null,
    });
    montar({ leituras: [] });
    await waitFor(() => expect(estatisticasDe).toHaveBeenCalled());
    expect(screen.queryByRole("heading", { name: "Maior maratona" })).toBe(null);
  });

  it("quem desligou o módulo, e o banco nem é consultado", () => {
    montar({ ordem: [OCULTOS, "maratona"] });
    expect(screen.queryByRole("heading", { name: "Maior maratona" })).toBe(null);
    expect(estatisticasDe).not.toHaveBeenCalled();
  });
});
