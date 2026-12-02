import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import Demonstracao from "../Demonstracao";
import { useStore } from "../../../store/useStore";

afterEach(cleanup);
const montar = (props = {}) =>
  render(<Demonstracao aoVoltar={vi.fn()} aoCriarConta={vi.fn()} {...props} />);
const selecionarTipo = (tipo) => {
  fireEvent.click(screen.getByRole("button", { name: /^Filtros/ }));
  fireEvent.click(
    within(screen.getByRole("dialog", { name: "Filtros da estante" })).getByRole("button", {
      name: tipo,
    })
  );
  fireEvent.click(screen.getByRole("button", { name: /^Ver \d+ obras?$/ }));
};
const card = (nome) => within(screen.getByRole("article", { name: nome }));

describe("experimentar uma estante sem conta", () => {
  it("altera progresso e favoritos sem modificar a loja nem o armazenamento", () => {
    const loja = useStore.getState();
    const armazenamento = { ...localStorage };
    montar();
    fireEvent.click(
      within(screen.getByRole("article", { name: "Berserk" })).getByRole("button", {
        name: "Aumentar capítulo",
      })
    );
    expect(
      within(screen.getByRole("article", { name: "Berserk" })).getByRole("button", { name: "213" })
        .textContent
    ).toBe("213");
    fireEvent.click(
      within(screen.getByRole("article", { name: "Arcane" })).getByRole("button", {
        name: /Favoritar|Remover dos favoritos/,
      })
    );
    expect(
      within(screen.getByRole("article", { name: "Arcane" }))
        .getByRole("button", { name: /Favoritar|Remover dos favoritos/ })
        .getAttribute("aria-pressed")
    ).toBe("true");
    expect(useStore.getState()).toBe(loja);
    expect({ ...localStorage }).toEqual(armazenamento);
  });

  it("usa a mesma trava de finalização e recomeça pelo Rever", () => {
    montar();
    expect(screen.getByLabelText("Status de Arcane").disabled).toBe(true);
    expect(card("Arcane").queryByRole("button", { name: "Diminuir episódio" })).toBeNull();
    fireEvent.click(card("Arcane").getByRole("button", { name: /Rever/ }));
    expect(screen.getByLabelText("Status de Arcane").value).toBe("lendo");
    fireEvent.click(card("Arcane").getByRole("button", { name: "0" }));
    fireEvent.change(screen.getByRole("spinbutton", { name: /^(Capítulo|Episódio) atual de / }), {
      target: { value: "999" },
    });
    fireEvent.blur(screen.getByRole("spinbutton", { name: /^(Capítulo|Episódio) atual de / }));
    expect(screen.getByLabelText("Status de Arcane").disabled).toBe(true);
    expect(card("Arcane").getByRole("progressbar").getAttribute("aria-valuenow")).toBe("100");
  });

  it("editar com Enter ou cancelar com Escape mantém o progresso e o foco da demo", async () => {
    const loja = useStore.getState();
    const armazenamento = { ...localStorage };
    montar();
    fireEvent.click(card("Berserk").getByRole("button", { name: "212" }));
    fireEvent.change(screen.getByRole("spinbutton", { name: /^(Capítulo|Episódio) atual de / }), {
      target: { value: "212.5" },
    });
    fireEvent.keyDown(screen.getByRole("spinbutton", { name: /^(Capítulo|Episódio) atual de / }), {
      key: "Enter",
    });
    await waitFor(() =>
      expect(document.activeElement).toBe(card("Berserk").getByRole("button", { name: "212.5" }))
    );
    fireEvent.click(card("Berserk").getByRole("button", { name: "212.5" }));
    fireEvent.change(screen.getByRole("spinbutton", { name: /^(Capítulo|Episódio) atual de / }), {
      target: { value: "0" },
    });
    fireEvent.keyDown(screen.getByRole("spinbutton", { name: /^(Capítulo|Episódio) atual de / }), {
      key: "Escape",
    });
    expect(card("Berserk").getByRole("button", { name: "212.5" })).toBe(document.activeElement);
    fireEvent.click(card("Berserk").getByRole("button", { name: "212.5" }));
    fireEvent.change(screen.getByRole("spinbutton", { name: /^(Capítulo|Episódio) atual de / }), {
      target: { value: "" },
    });
    fireEvent.blur(screen.getByRole("spinbutton", { name: /^(Capítulo|Episódio) atual de / }));
    expect(card("Berserk").getByRole("button", { name: "212.5" })).toBeTruthy();
    fireEvent.click(card("Arcane").getByRole("button", { name: /Rever/ }));
    fireEvent.click(card("Arcane").getByRole("button", { name: "0" }));
    fireEvent.change(screen.getByRole("spinbutton", { name: /^(Capítulo|Episódio) atual de / }), {
      target: { value: "999" },
    });
    fireEvent.keyDown(screen.getByRole("spinbutton", { name: /^(Capítulo|Episódio) atual de / }), {
      key: "Enter",
    });
    await waitFor(() =>
      expect(document.activeElement).toBe(card("Arcane").getByRole("button", { name: /Rever/ }))
    );
    expect(card("Arcane").getByRole("progressbar").getAttribute("aria-valuenow")).toBe("100");
    expect(useStore.getState()).toBe(loja);
    expect({ ...localStorage }).toEqual(armazenamento);
  });

  it("combina filtros, apresenta o vazio e permite recuperar os exemplos", () => {
    montar();
    selecionarTipo("Série/TV");
    expect(screen.getAllByRole("article")).toHaveLength(1);
    fireEvent.click(screen.getByRole("tab", { name: /Favoritos/ }));
    expect(screen.queryAllByRole("article")).toHaveLength(0);
    expect(screen.getByRole("heading", { name: "Nenhuma história por aqui." })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reiniciar exemplos" }));
    expect(screen.getAllByRole("article")).toHaveLength(6);
    expect(
      screen.queryByRole("button", { name: /Remover o filtro.*(?:Série|Filme|Livro|Mangá)/ })
    ).toBeNull();
    expect(screen.getByRole("tab", { name: /Todos/ }).getAttribute("aria-selected")).toBe("true");
  });

  it("adiciona uma obra, retira filtros que a esconderiam e finaliza pelo status", () => {
    montar();
    selecionarTipo("Mangá/Manhwa");
    fireEvent.click(screen.getByRole("tab", { name: /Favoritos/ }));
    fireEvent.change(screen.getByLabelText("Buscar obra pelo nome"), {
      target: { value: "Berserk" },
    });
    fireEvent.click(screen.getByText("Adicionar obra de exemplo"));
    fireEvent.change(screen.getByLabelText("Nome da obra"), { target: { value: "  Meu livro  " } });
    fireEvent.change(screen.getByLabelText("Mídia da nova obra"), { target: { value: "livro" } });
    fireEvent.change(screen.getByLabelText("Páginas"), { target: { value: "200" } });
    fireEvent.submit(
      screen.getByRole("button", { name: "Adicionar à demonstração" }).closest("form")
    );
    expect(screen.getAllByRole("article")).toHaveLength(7);
    expect(screen.getByLabelText("Buscar obra pelo nome").value).toBe("");
    expect(card("Meu livro").getByRole("progressbar").getAttribute("aria-valuemax")).toBe("100");
    fireEvent.change(screen.getByLabelText("Status de Meu livro"), {
      target: { value: "finalizado" },
    });
    expect(card("Meu livro").getByRole("progressbar").getAttribute("aria-valuenow")).toBe("100");
    fireEvent.click(screen.getByRole("button", { name: "Reiniciar exemplos" }));
    expect(screen.queryByRole("article", { name: "Meu livro" })).toBeNull();
  });

  it("busca pelos nomes e tags e combina o nome com mídia e status", () => {
    montar();
    fireEvent.change(screen.getByLabelText("Buscar obra pelo nome"), { target: { value: "Além" } });
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("article", { name: "Além das nuvens" })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /Em pausa/ }));
    selecionarTipo("Filme");
    expect(screen.getAllByRole("article")).toHaveLength(1);
    selecionarTipo("Livro");
    expect(screen.queryByRole("article")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Reiniciar exemplos" }));
    expect(screen.getByLabelText("Buscar obra pelo nome").value).toBe("");
    expect(screen.getAllByRole("article")).toHaveLength(6);
  });

  it("limpa uma seleção vazia sem reiniciar progresso, favoritos ou a obra adicionada", () => {
    const loja = useStore.getState();
    const armazenamento = { ...localStorage };
    montar();
    fireEvent.click(
      within(screen.getByRole("article", { name: "Berserk" })).getByRole("button", {
        name: "Aumentar capítulo",
      })
    );
    fireEvent.click(
      within(screen.getByRole("article", { name: "Arcane" })).getByRole("button", {
        name: /Favoritar|Remover dos favoritos/,
      })
    );
    fireEvent.click(screen.getByText("Adicionar obra de exemplo"));
    fireEvent.change(screen.getByLabelText("Nome da obra"), { target: { value: "Minha leitura" } });
    fireEvent.submit(
      screen.getByRole("button", { name: "Adicionar à demonstração" }).closest("form")
    );
    fireEvent.change(screen.getByLabelText("Buscar obra pelo nome"), {
      target: { value: "inexistente" },
    });
    selecionarTipo("Livro");
    fireEvent.click(screen.getByRole("tab", { name: /Favoritos/ }));
    expect(screen.queryAllByRole("article")).toHaveLength(0);
    expect(screen.getByRole("status", { name: "Resultados da demonstração" }).textContent).toMatch(
      /0 obras/
    );
    fireEvent.click(screen.getByRole("button", { name: "Limpar os filtros" }));
    expect(screen.getAllByRole("article")).toHaveLength(2);
    expect(screen.getByRole("tab", { name: /Favoritos/ }).getAttribute("aria-selected")).toBe(
      "true"
    );
    expect(
      within(screen.getByRole("article", { name: "Berserk" })).getByRole("button", { name: "213" })
        .textContent
    ).toBe("213");
    expect(
      within(screen.getByRole("article", { name: "Arcane" }))
        .getByRole("button", { name: /Favoritar|Remover dos favoritos/ })
        .getAttribute("aria-pressed")
    ).toBe("true");
    expect(screen.queryByRole("button", { name: /Remover o filtro/ })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: /Favoritos/ }));
    fireEvent.click(screen.getByRole("tab", { name: /Todos/ }));
    expect(screen.getAllByRole("article")).toHaveLength(7);
    expect(screen.getByRole("article", { name: "Minha leitura" })).toBeTruthy();
    expect(useStore.getState()).toBe(loja);
    // A única escrita permitida é a da obra que a PESSOA criou, para o
    // primeiro login oferecer trazê-la (lib/demonstracaoGuardada.js).
    // Nenhuma outra chave, e nunca a loja nem a rede.
    const { "estante:demo-obras": guardada, ...resto } = { ...localStorage };
    expect(resto).toEqual(armazenamento);
    expect(JSON.parse(guardada).obras.map((o) => o.name)).toEqual(["Minha leitura"]);
  });

  it("remove filtros isolados mantendo aba e progresso e recupera o foco", () => {
    montar();
    selecionarTipo("Filme");
    fireEvent.click(screen.getByRole("tab", { name: /Em pausa/ }));
    fireEvent.change(screen.getByLabelText("Buscar obra pelo nome"), {
      target: { value: "Berserk" },
    });
    const busca = screen.getByRole("button", { name: 'Remover o filtro "Berserk"' });
    act(() => busca.focus());
    fireEvent.click(busca);
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Remover o filtro Filme" })
    );
    expect(screen.getByRole("button", { name: "Remover o filtro Filme" })).toBeTruthy();
    expect(screen.getAllByRole("article")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Remover o filtro Filme" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: /^Filtros/ }));
    expect(screen.getByRole("tab", { name: /Em pausa/ }).getAttribute("aria-selected")).toBe(
      "true"
    );
    expect(screen.getByRole("article", { name: "Além das nuvens" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Buscar obra pelo nome"), {
      target: { value: "inexistente" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }));
    expect(screen.getByLabelText("Buscar obra pelo nome").value).toBe("");
    expect(screen.getByRole("tab", { name: /Em pausa/ }).getAttribute("aria-selected")).toBe(
      "true"
    );
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("article", { name: "Além das nuvens" })).toBeTruthy();
  });

  it("orienta como favoritar quando a última favorita sai da aba", () => {
    montar();
    fireEvent.click(screen.getByRole("tab", { name: /Favoritos/ }));
    fireEvent.click(
      within(screen.getByRole("article", { name: "Berserk" })).getByRole("button", {
        name: /Favoritar|Remover dos favoritos/,
      })
    );
    expect(screen.getByRole("heading", { name: "Nenhum favorito marcado." })).toBeTruthy();
    expect(screen.getByText(/Toque na ★ de qualquer obra/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ver todas as obras" }));
    expect(
      within(screen.getByRole("article", { name: "Berserk" }))
        .getByRole("button", { name: /Favoritar|Remover dos favoritos/ })
        .getAttribute("aria-pressed")
    ).toBe("false");
    fireEvent.click(
      within(screen.getByRole("article", { name: "Arcane" })).getByRole("button", {
        name: /Favoritar|Remover dos favoritos/,
      })
    );
    fireEvent.click(screen.getByRole("tab", { name: /Favoritos/ }));
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("article", { name: "Arcane" })).toBeTruthy();
  });

  it("navega pelas abas pelo teclado e atualiza contagens depois das ações", () => {
    montar();
    const todos = screen.getByRole("tab", { name: "Todos 6" });
    todos.focus();
    fireEvent.keyDown(todos, { key: "ArrowRight" });
    const lendo = screen.getByRole("tab", { name: "Lendo 2" });
    expect(document.activeElement).toBe(lendo);
    expect(lendo.getAttribute("aria-selected")).toBe("true");
    expect(screen.getAllByRole("article")).toHaveLength(2);
    fireEvent.change(screen.getByLabelText("Status de Haikyu!!"), {
      target: { value: "finalizado" },
    });
    expect(screen.getByRole("tab", { name: "Lendo 1" })).toBe(lendo);
    expect(screen.getByRole("tab", { name: "Finalizados 2" })).toBeTruthy();
    expect(screen.queryByRole("article", { name: "Haikyu!!" })).toBeNull();
    fireEvent.keyDown(lendo, { key: "End" });
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: /Favoritos 1$/ }));
    fireEvent.keyDown(document.activeElement, { key: "ArrowRight" });
    expect(document.activeElement).toBe(todos);
    fireEvent.keyDown(todos, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: /Favoritos 1$/ }));
    fireEvent.keyDown(document.activeElement, { key: "Home" });
    expect(document.activeElement).toBe(todos);
    fireEvent.keyDown(todos, { key: "Tab" });
    expect(todos.getAttribute("aria-selected")).toBe("true");
  });

  it("rejeita um total inválido e não adiciona nomes vazios", () => {
    montar();
    fireEvent.click(screen.getByText("Adicionar obra de exemplo"));
    const form = screen.getByRole("button", { name: "Adicionar à demonstração" }).closest("form");
    fireEvent.change(screen.getByLabelText("Nome da obra"), { target: { value: "Teste" } });
    for (const value of ["0", "1.5", "100001"]) {
      fireEvent.change(screen.getByLabelText("Capítulo final"), { target: { value } });
      fireEvent.submit(form);
      expect(screen.getByRole("alert").textContent).toMatch(/total inteiro/);
    }
    fireEvent.change(screen.getByLabelText("Capítulo final"), { target: { value: "12" } });
    fireEvent.change(screen.getByLabelText("Nome da obra"), { target: { value: "  " } });
    fireEvent.submit(form);
    expect(screen.getByRole("alert").textContent).toMatch(/nome da obra/);
    expect(screen.getAllByRole("article")).toHaveLength(6);
  });
});

describe("ações compartilhadas com a estante", () => {
  it.each([
    ["Histórico", "Histórico do exemplo"],
    ["Recomendar", "Recomendar uma obra"],
    ["Modo Foco", "Modo Foco"],
  ])("%s fecha o menu e devolve o foco ao abrir e fechar a janela", async (acao, titulo) => {
    const loja = useStore.getState();
    const armazenamento = { ...localStorage };
    montar();
    const abridor = card("Berserk").getByRole("button", { name: "Mais ações para Berserk" });
    fireEvent.click(abridor);
    fireEvent.click(screen.getByRole("menuitem", { name: acao }));
    const dialogo = screen.getByRole("dialog", { name: titulo });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(dialogo.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document.activeElement, { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(abridor));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(abridor.getAttribute("aria-expanded")).toBe("false");
    expect(useStore.getState()).toBe(loja);
    expect({ ...localStorage }).toEqual(armazenamento);
  });

  it("limpa a busca no arquivo e mantém a obra, seu progresso e a aba", () => {
    const loja = useStore.getState();
    const armazenamento = { ...localStorage };
    montar();
    fireEvent.click(card("Berserk").getByRole("button", { name: "Aumentar capítulo" }));
    fireEvent.click(card("Berserk").getByRole("button", { name: "Mais ações para Berserk" }));
    fireEvent.click(card("Berserk").getByRole("menuitem", { name: "Arquivar" }));
    fireEvent.click(screen.getByRole("button", { name: "Arquivadas" }));
    fireEvent.click(screen.getByRole("tab", { name: /Favoritos/ }));
    fireEvent.change(screen.getByLabelText("Buscar obra pelo nome"), {
      target: { value: "inexistente" },
    });
    expect(screen.getByRole("heading", { name: "Nenhuma história por aqui." })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Arquivo vazio." })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Limpar os filtros" }));
    expect(screen.getByRole("button", { name: "Arquivadas" }).getAttribute("aria-pressed")).toBe(
      "true"
    );
    expect(screen.getByRole("tab", { name: /Favoritos/ }).getAttribute("aria-selected")).toBe(
      "true"
    );
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: /Favoritos/ }));
    expect(card("Berserk").getByRole("button", { name: "213" })).toBeTruthy();
    expect(screen.getAllByRole("status", { name: "Resultados da demonstração" })).toHaveLength(1);
    expect(
      screen.getByRole("status", { name: "Resultados da demonstração" }).closest(".barra-trabalho")
    ).toBeTruthy();
    expect(useStore.getState()).toBe(loja);
    expect({ ...localStorage }).toEqual(armazenamento);
  });

  it("uma aba vazia no arquivo leva a todas as arquivadas, e o arquivo vazio volta à estante", () => {
    montar();
    fireEvent.click(card("Berserk").getByRole("button", { name: "Mais ações para Berserk" }));
    fireEvent.click(card("Berserk").getByRole("menuitem", { name: "Arquivar" }));
    fireEvent.click(screen.getByRole("button", { name: "Arquivadas" }));
    fireEvent.click(screen.getByRole("tab", { name: /Finalizados/ }));
    expect(screen.getByRole("heading", { name: "Nenhuma obra finalizada ainda." })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ver todas as obras" }));
    expect(screen.getByRole("button", { name: "Arquivadas" }).getAttribute("aria-pressed")).toBe(
      "true"
    );
    expect(screen.getByRole("article", { name: "Berserk" })).toBeTruthy();
    fireEvent.click(card("Berserk").getByRole("button", { name: "Mais ações para Berserk" }));
    fireEvent.click(card("Berserk").getByRole("menuitem", { name: "Desarquivar" }));
    expect(screen.getByRole("heading", { name: "Arquivo vazio." })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Voltar à estante" }));
    expect(screen.getByRole("button", { name: "Arquivadas" }).getAttribute("aria-pressed")).toBe(
      "false"
    );
    expect(screen.getAllByRole("article")).toHaveLength(6);
  });

  it("abre o arquivo quando todos os exemplos foram arquivados e permite adicionar após excluir todos", () => {
    montar();
    for (const artigo of screen.getAllByRole("article")) {
      const controles = within(artigo);
      fireEvent.click(controles.getByRole("button", { name: /Mais ações para/ }));
      fireEvent.click(controles.getByRole("menuitem", { name: "Arquivar" }));
    }
    fireEvent.click(screen.getByRole("button", { name: "Ver obras arquivadas" }));
    expect(screen.getAllByRole("article")).toHaveLength(6);
    for (const artigo of screen.getAllByRole("article")) {
      fireEvent.click(within(artigo).getByRole("button", { name: /Mais ações para/ }));
      const excluir = within(artigo).getByRole("menuitem", { name: /Excluir/ });
      fireEvent.click(excluir);
      fireEvent.click(excluir);
    }
    fireEvent.click(screen.getByRole("button", { name: "Voltar à estante" }));
    fireEvent.click(screen.getByRole("button", { name: "Adicionar obra de exemplo" }));
    expect(document.activeElement).toBe(screen.getByLabelText("Nome da obra"));
    fireEvent.change(screen.getByLabelText("Nome da obra"), {
      target: { value: "Próxima história" },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: "Adicionar à demonstração" }).closest("form")
    );
    expect(screen.getByRole("article", { name: "Próxima história" })).toBeTruthy();
  });

  it("combina tags por todas ou qualquer uma, ordena por nota e limpa sem perder progresso", () => {
    montar();
    fireEvent.click(card("Berserk").getByRole("button", { name: "Aumentar capítulo" }));
    fireEvent.click(screen.getByRole("button", { name: /^Filtros/ }));
    const painel = within(screen.getByRole("dialog", { name: "Filtros da estante" }));
    fireEvent.click(painel.getByRole("button", { name: "#ação" }));
    fireEvent.click(painel.getByRole("button", { name: "#animação" }));
    expect(painel.getByRole("button", { name: "Ver 0 obras" })).toBeTruthy();
    fireEvent.click(painel.getByRole("radio", { name: "Qualquer tag" }));
    expect(painel.getByRole("button", { name: "Ver 2 obras" })).toBeTruthy();
    fireEvent.change(painel.getByLabelText("Nota mínima"), { target: { value: "10" } });
    expect(painel.getByRole("button", { name: "Ver 1 obra" })).toBeTruthy();
    fireEvent.click(painel.getByRole("button", { name: "Limpar" }));
    fireEvent.click(painel.getByRole("radio", { name: "Nota", exact: true }));
    fireEvent.click(painel.getByRole("button", { name: "Ver 6 obras" }));
    expect(
      within(screen.getAllByRole("article")[0]).getByRole("heading", { name: "Berserk" })
    ).toBeTruthy();
    expect(card("Berserk").getByRole("button", { name: "213" })).toBeTruthy();
  });

  it("edita, arquiva e exclui somente os exemplos, sem chamar a rede", () => {
    const loja = useStore.getState();
    const armazenamento = { ...localStorage };
    const rede = vi.spyOn(globalThis, "fetch");
    montar();
    fireEvent.click(card("Berserk").getByRole("button", { name: "Mais ações para Berserk" }));
    fireEvent.click(card("Berserk").getByRole("menuitem", { name: "Editar Berserk" }));
    fireEvent.change(
      within(screen.getByRole("dialog", { name: "Editar obra de exemplo" })).getByLabelText(
        "Nome da obra"
      ),
      { target: { value: "Minha obra" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "Salvar exemplo" }));
    expect(card("Minha obra").getByRole("button", { name: "212" })).toBeTruthy();
    fireEvent.click(card("Minha obra").getByRole("button", { name: "Mais ações para Minha obra" }));
    fireEvent.click(card("Minha obra").getByRole("menuitem", { name: "Arquivar" }));
    expect(screen.queryByRole("article", { name: "Minha obra" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Arquivadas" }));
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(card("Minha obra").queryByRole("button", { name: "#_arquivada" })).toBeNull();
    fireEvent.click(card("Minha obra").getByRole("button", { name: "Mais ações para Minha obra" }));
    const excluir = card("Minha obra").getByRole("menuitem", { name: "Excluir Minha obra" });
    fireEvent.click(excluir);
    expect(screen.getByRole("article", { name: "Minha obra" })).toBeTruthy();
    fireEvent.click(excluir);
    expect(screen.queryByRole("article", { name: "Minha obra" })).toBeNull();
    expect(useStore.getState()).toBe(loja);
    expect({ ...localStorage }).toEqual(armazenamento);
    expect(rede).not.toHaveBeenCalled();
    rede.mockRestore();
  });
});

describe("faixa de convite da demonstração", () => {
  it("só aparece depois do primeiro toque, e leva ao cadastro", () => {
    const aoCriarConta = vi.fn();
    montar({ aoCriarConta });
    expect(document.querySelector(".demo-faixa")).toBeNull();

    fireEvent.click(
      within(screen.getByRole("article", { name: "Berserk" })).getByRole("button", {
        name: "Aumentar capítulo",
      })
    );
    const faixa = document.querySelector(".demo-faixa");
    expect(faixa).toBeTruthy();
    expect(faixa.textContent).toContain("Gostou?");

    fireEvent.click(within(faixa).getByRole("button", { name: /Criar minha estante/ }));
    expect(aoCriarConta).toHaveBeenCalled();
  });
});

describe("a demo no celular", () => {
  it("mostra 2 de 6 e oferece ver o resto", () => {
    montar();
    const contagem = screen.getByRole("status", { name: "Resultados da demonstração" });
    expect(contagem.querySelector(".demo-contagem-celular").textContent).toBe("2 de 6 obras");
    fireEvent.click(screen.getByRole("button", { name: "Ver as 6 obras" }));
    expect(contagem.querySelector(".demo-contagem-celular").textContent).toBe("6 obras");
    expect(document.getElementById("demo-lista").classList.contains("todas")).toBe(true);
    expect(screen.queryByRole("button", { name: "Ver as 6 obras" })).toBeNull();
  });
});
