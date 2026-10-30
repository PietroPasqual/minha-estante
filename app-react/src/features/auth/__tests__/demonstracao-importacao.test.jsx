import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import Demonstracao from "../Demonstracao";
import { useStore } from "../../../store/useStore";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const montar = () => {
  render(<Demonstracao aoVoltar={vi.fn()} aoCriarConta={vi.fn()} />);
  fireEvent.click(screen.getByText("Experimentar importação de lista"));
  fireEvent.click(screen.getByRole("button", { name: "Ver prévia de exemplo" }));
};
const importar = (quantidade = 2) =>
  screen.getByRole("button", {
    name: `Importar ${quantidade} ${quantidade === 1 ? "exemplo" : "exemplos"}`,
  });
const card = (nome) => within(screen.getByRole("article", { name: nome }));

describe("importação na demonstração pública", () => {
  it("mostra a prévia sem importar e separa Berserk como duplicata", () => {
    montar();
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    expect(screen.getByRole("checkbox", { name: /Frieren/ }).checked).toBe(true);
    expect(screen.queryByRole("checkbox", { name: /Berserk/ })).toBeNull();
    expect(screen.getByText(/Estas obras serão ignoradas/)).toBeTruthy();
    expect(screen.getAllByRole("article")).toHaveLength(6);
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Confira antes de importar" })
    );
  });

  it("importa só a obra escolhida, com progresso, sem tocar na loja, no armazenamento ou na rede", () => {
    const loja = useStore.getState();
    const armazenamento = { ...localStorage };
    const rede = vi.spyOn(globalThis, "fetch");
    montar();
    fireEvent.click(screen.getByRole("button", { name: /^Filtros/ }));
    fireEvent.click(screen.getByRole("button", { name: "Livro", exact: true }));
    fireEvent.click(screen.getByRole("button", { name: /^Ver \d+ obras?$/ }));
    fireEvent.click(screen.getByRole("tab", { name: /Favoritos/ }));
    fireEvent.change(screen.getByLabelText("Buscar obra pelo nome"), {
      target: { value: "inexistente" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: /Mob Psycho 100/ }));
    fireEvent.click(importar(1));
    expect(screen.getAllByRole("article")).toHaveLength(7);
    expect(card("Frieren").getByRole("progressbar").getAttribute("aria-valuenow")).toBe("29");
    expect(card("Frieren").getByRole("progressbar").getAttribute("aria-valuemax")).toBe("100");
    expect(screen.getByLabelText("Status de Frieren").value).toBe("lendo");
    expect(screen.queryByRole("article", { name: "Mob Psycho 100" })).toBeNull();
    expect(screen.getByText("1 obra importada · 1 já estava.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Remover o filtro Livro" })).toBeNull();
    expect(screen.getByLabelText("Buscar obra pelo nome").value).toBe("");
    expect(screen.getByRole("tab", { name: /Todos/ }).getAttribute("aria-selected")).toBe("true");
    expect(useStore.getState()).toBe(loja);
    // A única escrita permitida é a da obra que a PESSOA criou, para o
    // primeiro login oferecer trazê-la (lib/demonstracaoGuardada.js).
    // Nenhuma outra chave, e nunca a loja nem a rede.
    const { "estante:demo-obras": guardada, ...resto } = { ...localStorage };
    expect(resto).toEqual(armazenamento);
    expect(JSON.parse(guardada).obras.map((o) => o.name)).toEqual(["Frieren"]);
    expect(rede).not.toHaveBeenCalled();
  });

  it("permite desmarcar todas e impede importar sem seleção", () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Desmarcar todas" }));
    expect(importar(0).disabled).toBe(true);
    fireEvent.click(importar(0));
    expect(screen.getAllByRole("article")).toHaveLength(6);
    fireEvent.click(screen.getByRole("button", { name: "Marcar todas" }));
    expect(importar().disabled).toBe(false);
  });

  it("preserva o progresso existente, importa status finalizado e não repete uma segunda importação", () => {
    montar();
    fireEvent.click(
      within(screen.getByRole("article", { name: "Berserk" })).getByRole("button", {
        name: "Aumentar capítulo",
      })
    );
    fireEvent.click(importar());
    expect(card("Berserk").getByRole("progressbar").getAttribute("aria-valuenow")).toBe("59");
    expect(screen.getByLabelText("Status de Mob Psycho 100").value).toBe("finalizado");
    expect(card("Mob Psycho 100").getByRole("progressbar").getAttribute("aria-valuenow")).toBe(
      "100"
    );
    expect(screen.getByText("2 obras importadas · 1 já estava.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Conferir a lista novamente" }));
    expect(screen.getByText(/Todas as obras desta lista já estão/)).toBeTruthy();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(importar(0).disabled).toBe(true);
    expect(screen.getAllByRole("article")).toHaveLength(8);
  });

  it("reconfere duplicatas adicionadas manualmente depois da prévia", () => {
    montar();
    fireEvent.click(screen.getByRole("checkbox", { name: /Mob Psycho 100/ }));
    fireEvent.click(screen.getByText("Adicionar obra de exemplo"));
    fireEvent.change(screen.getByLabelText("Nome da obra"), { target: { value: "Frieren" } });
    fireEvent.change(screen.getByLabelText("Mídia da nova obra"), { target: { value: "anime" } });
    fireEvent.submit(
      screen.getByRole("button", { name: "Adicionar à demonstração" }).closest("form")
    );
    fireEvent.click(importar(1));
    expect(screen.getAllByRole("article")).toHaveLength(7);
    expect(card("Frieren").getByRole("progressbar").getAttribute("aria-valuenow")).toBe("0");
    expect(screen.getByText("0 obras importadas · 2 já estavam.")).toBeTruthy();
    expect(screen.getByText(/Nenhuma obra nova foi adicionada/)).toBeTruthy();
  });

  it("reinicia também a simulação e calcula uma nova prévia", () => {
    montar();
    fireEvent.click(importar());
    fireEvent.click(screen.getByRole("button", { name: "Reiniciar exemplos" }));
    expect(screen.queryByText("Resultado da simulação")).toBeNull();
    expect(screen.getAllByRole("article")).toHaveLength(6);
    fireEvent.click(screen.getByText("Experimentar importação de lista"));
    fireEvent.click(screen.getByRole("button", { name: "Ver prévia de exemplo" }));
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
  });
});
