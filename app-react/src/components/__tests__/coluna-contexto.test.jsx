import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { useStore } from "../../store/useStore";
import ColunaContexto from "../ColunaContexto";

const obra = (p) => ({
  id: p.id,
  name: p.name,
  status: p.status || "lendo",
  chapter: p.chapter ?? 0,
  last_chapter: p.last_chapter ?? null,
  updated_at: p.updated_at,
  tags: [],
});

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "eu" },
    streak: { atual: 0, hojeLido: false },
    obras: [],
    ...p,
  });

beforeEach(() => montar());
afterEach(cleanup);

// ---------- a coluna que só existe onde cabe ----------
// O `HomePage` decide se ela é MONTADA (a 1600px, pela conta do card em
// lista); estes testes cobrem o que ela faz depois de montada — e a
// regra mais importante das duas: uma coluna sem conteúdo não é
// desenhada. Ela ocuparia 280px para dizer que não tem nada a dizer.
describe("ColunaContexto", () => {
  it("sem obra em andamento, ela não existe", () => {
    montar({ obras: [obra({ id: "1", name: "Frieren", status: "comecar" })] });
    const { container } = render(<ColunaContexto />);
    expect(container.firstChild, "uma coluna vazia é pior que nenhuma").toBeNull();
  });

  it("lista as obras em andamento, da mexida mais recente para a mais antiga", () => {
    montar({
      obras: [
        obra({ id: "1", name: "Berserk", updated_at: "2026-01-01" }),
        obra({ id: "2", name: "Vinland", updated_at: "2026-03-01" }),
        obra({ id: "3", name: "Frieren", status: "finalizado", updated_at: "2026-04-01" }),
      ],
    });
    render(<ColunaContexto />);
    const nomes = [...document.querySelectorAll(".ctx-txt strong")].map((n) => n.textContent);
    expect(nomes, "a finalizada não é 'continuar', e a ordem é a de 'Recentes'").toEqual([
      "Vinland",
      "Berserk",
    ]);
  });

  it("no máximo quatro: a coluna é referência, não uma segunda estante", () => {
    montar({
      obras: Array.from({ length: 9 }, (_, i) =>
        obra({ id: String(i), name: `Obra ${i}`, updated_at: `2026-01-0${i + 1}` })
      ),
    });
    render(<ColunaContexto />);
    expect(document.querySelectorAll(".ctx-item")).toHaveLength(4);
  });

  it("o progresso mostra o total quando ele existe, e só o atual quando não", () => {
    montar({
      obras: [
        obra({ id: "1", name: "Com total", chapter: 12, last_chapter: 40, updated_at: "2026-02" }),
        obra({ id: "2", name: "Sem total", chapter: 5, updated_at: "2026-01" }),
      ],
    });
    render(<ColunaContexto />);
    const progs = [...document.querySelectorAll(".ctx-prog")].map((n) => n.textContent);
    expect(progs).toEqual(["12 / 40", "5"]);
  });

  // O `+1` é o MESMO `mudarCap` do card. Se um dia divergirem, a coluna
  // passa a ser um segundo jeito de marcar progresso — e dois jeitos
  // divergem.
  it("o +1 avança o capítulo pelo mesmo caminho do card", () => {
    montar({
      obras: [obra({ id: "1", name: "Berserk", chapter: 12, updated_at: "2026-02" })],
    });
    render(<ColunaContexto />);
    fireEvent.click(screen.getByRole("button", { name: "Avançar um em Berserk" }));
    expect(useStore.getState().obras[0].chapter).toBe(13);
  });

  it("é conteúdo complementar, e diz isso a quem lê a tela", () => {
    montar({ obras: [obra({ id: "1", name: "Berserk", updated_at: "2026-02" })] });
    render(<ColunaContexto />);
    expect(screen.getByRole("complementary", { name: "Contexto da estante" })).toBeTruthy();
  });

  it("a sequência só aparece quando existe", () => {
    montar({ obras: [obra({ id: "1", name: "Berserk", updated_at: "2026-02" })] });
    const { container, unmount } = render(<ColunaContexto />);
    expect(container.querySelector(".ctx-streak")).toBeNull();
    unmount();

    montar({
      obras: [obra({ id: "1", name: "Berserk", updated_at: "2026-02" })],
      streak: { atual: 7, hojeLido: true },
    });
    render(<ColunaContexto />);
    expect(screen.getByText("7 dias seguidos")).toBeTruthy();
  });
});
