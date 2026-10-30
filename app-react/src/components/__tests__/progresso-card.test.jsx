import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CardConteudo } from "../Card";
import Tabs from "../Tabs";
import Estante from "../../features/estante/Estante";
import { useStore } from "../../store/useStore";

const obra = {
  id: "progresso",
  name: "Berserk",
  tipo: "manga",
  chapter: 12,
  last_chapter: 364,
  status: "lendo",
  tags: [],
  favorite: true,
};
const abrir = (valor) => {
  fireEvent.click(screen.getByRole("button", { name: "12" }));
  const campo = screen.getByRole("spinbutton", { name: "Capítulo atual de Berserk" });
  if (valor !== undefined) fireEvent.change(campo, { target: { value: valor } });
  return campo;
};
const montar = () => {
  const salvar = vi.fn();
  render(<CardConteudo obra={obra} acoes={{ definirCap: salvar }} />);
  return salvar;
};
afterEach(cleanup);

describe("edição do progresso no cartão compartilhado", () => {
  it.each([
    ["manga", "Capítulo"],
    ["serie", "Episódio"],
    ["anime", "Episódio"],
    ["dorama", "Episódio"],
    ["livro", "Página"],
    ["filme", "Minuto"],
  ])("identifica os controles de %s pela unidade %s e pelo nome da obra", (tipo, unidade) => {
    const mudarCap = vi.fn();
    render(<CardConteudo obra={{ ...obra, tipo }} acoes={{ mudarCap }} />);
    fireEvent.click(screen.getByRole("button", { name: `Aumentar ${unidade.toLowerCase()}` }));
    fireEvent.click(screen.getByRole("button", { name: `Diminuir ${unidade.toLowerCase()}` }));
    expect(mudarCap.mock.calls).toEqual([
      [obra.id, 1],
      [obra.id, -1],
    ]);
    fireEvent.click(screen.getByTitle(`Editar ${unidade.toLowerCase()} de Berserk`));
    const campo = screen.getByRole("spinbutton", { name: `${unidade} atual de Berserk` });
    expect(document.activeElement).toBe(campo);
    fireEvent.keyDown(campo, { key: "Escape" });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "12" }));
  });
  it("abre com foco e permite capítulos fracionados", async () => {
    const salvar = montar();
    const campo = abrir("12.5");
    expect(document.activeElement).toBe(campo);
    expect(campo.inputMode).toBe("decimal");
    expect(campo.checkValidity()).toBe(true);
    fireEvent.keyDown(campo, { key: "Enter" });
    expect(salvar).toHaveBeenCalledExactlyOnceWith(obra.id, "12.5");
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "12" }))
    );
  });

  it("Escape descarta a edição e volta ao número sem propagar à janela", () => {
    const salvar = montar();
    const campo = abrir("99");
    const janela = vi.fn();
    window.addEventListener("keydown", janela);
    try {
      expect(fireEvent.keyDown(campo, { key: "Escape" })).toBe(false);
      expect(salvar).not.toHaveBeenCalled();
      expect(screen.queryByRole("spinbutton")).toBeNull();
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "12" }));
      expect(janela).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener("keydown", janela);
    }
  });

  it.each(["", "-1", "não é um número"])(
    "sair de um campo inválido (%s) preserva o progresso",
    (valor) => {
      const salvar = montar();
      const campo = abrir(valor);
      fireEvent.blur(campo);
      expect(salvar).not.toHaveBeenCalled();
      expect(screen.getByRole("button", { name: "12" })).toBeTruthy();
    }
  );

  it.each(["", "-1"])(
    "Enter exige corrigir o valor inválido (%s) e Escape ainda cancela",
    (valor) => {
      const salvar = montar();
      const campo = abrir(valor);
      expect(campo.checkValidity()).toBe(false);
      fireEvent.keyDown(campo, { key: "Enter" });
      expect(salvar).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(campo);
      fireEvent.keyDown(campo, { key: "Escape" });
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "12" }));
    }
  );

  it("salva zero explicitamente e permite seguir para outro controle", async () => {
    const salvar = montar();
    abrir("0");
    const menu = screen.getByRole("button", { name: "Mais ações para Berserk" });
    await act(async () => menu.focus());
    expect(salvar).toHaveBeenCalledExactlyOnceWith(obra.id, "0");
    expect(document.activeElement).toBe(menu);
  });

  it("volta ao Reler quando a gravação termina a obra depois de atualizar o número", async () => {
    let terminar;
    const salvar = vi.fn(
      () =>
        new Promise((resolve) => {
          terminar = resolve;
        })
    );
    const { rerender } = render(<CardConteudo obra={obra} acoes={{ definirCap: salvar }} />);
    fireEvent.keyDown(abrir("999"), { key: "Enter" });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "12" }));
    await act(async () => {
      rerender(
        <CardConteudo
          obra={{ ...obra, chapter: 364, status: "finalizado" }}
          acoes={{ definirCap: salvar }}
        />
      );
      terminar();
    });
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole("button", { name: /Reler/ }))
    );
  });

  it.each(["lendo", "todos", "favoritos"])(
    "a finalização na aba %s entrega o foco ao controle que permanece",
    async (aba) => {
      const estado = useStore.getState();
      let terminar;
      const salvar = vi.fn(
        () =>
          new Promise((resolve) => {
            terminar = resolve;
          })
      );
      useStore.setState({
        obras: [obra],
        aba,
        definirCap: salvar,
        selecionadas: [],
        carregando: false,
        busca: "",
        filtroTipo: "",
        tagsAtivas: [],
        notaMin: 0,
        viewMode: "lista",
        mostrarArquivadas: false,
      });
      try {
        render(
          <>
            <Tabs />
            <Estante />
          </>
        );
        fireEvent.keyDown(abrir("364"), { key: "Enter" });
        await act(async () => {
          useStore.setState({ obras: [{ ...obra, chapter: 364, status: "finalizado" }] });
          terminar();
        });
        if (aba === "lendo") {
          await waitFor(() =>
            expect(document.activeElement).toBe(document.getElementById("aba-lendo"))
          );
          await waitFor(() => expect(screen.queryByRole("article")).toBeNull());
          expect(document.activeElement).toBe(document.getElementById("aba-lendo"));
        } else {
          await waitFor(() =>
            expect(document.activeElement).toBe(screen.getByRole("button", { name: /Reler/ }))
          );
        }
      } finally {
        cleanup();
        useStore.setState(estado, true);
      }
    }
  );
});

// ---------- +10 onde a unidade é miúda ----------
// Quarenta páginas eram quarenta toques. Capítulo e episódio continuam de
// um em um.
describe("o +10 de página e minuto", () => {
  it.each([
    ["livro", "página"],
    ["filme", "minuto"],
  ])("%s ganha o +10", (tipo, unidade) => {
    const mudarCap = vi.fn();
    render(<CardConteudo obra={{ ...obra, tipo }} acoes={{ mudarCap }} />);
    fireEvent.click(screen.getByRole("button", { name: `Aumentar 10 ${unidade}` }));
    expect(mudarCap).toHaveBeenCalledWith(obra.id, 10);
  });

  it.each(["manga", "anime", "serie"])("%s não tem +10", (tipo) => {
    render(<CardConteudo obra={{ ...obra, tipo }} acoes={{ mudarCap: vi.fn() }} />);
    expect(screen.queryByRole("button", { name: /Aumentar 10/ })).toBeNull();
  });
});
