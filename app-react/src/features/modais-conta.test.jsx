import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

const { salvarPerfil, escrever, denunciar, bloquearPessoa } = vi.hoisted(() => ({
  salvarPerfil: vi.fn(),
  escrever: vi.fn(),
  denunciar: vi.fn(),
  bloquearPessoa: vi.fn(),
}));
vi.mock("../services/perfilService", () => ({ salvarPerfil }));
vi.mock("../services/depoimentoService", () => ({ escrever }));
vi.mock("../services/denunciaService", () => ({ denunciar }));

import { useStore } from "../store/useStore";
import OrdemModulosModal from "./perfil/OrdemModulosModal";
import EscreverDepoimentoModal from "./perfil/EscreverDepoimentoModal";
import DenunciarModal from "./social/DenunciarModal";
import BloquearModal from "./social/BloquearModal";

const perfilDe = (id) => ({ user_id: id, display_name: `Pessoa ${id}`, ordem_modulos: null });
const alvosDe = (id) => ({
  ordemModulosAberta: true,
  depoimentoAberto: { donoId: `amigo-${id}`, nome: `Amigo de ${id}` },
  denunciaAberta: { tipo: "perfil", alvoId: `amigo-${id}`, titulo: `Amigo de ${id}` },
  bloqueioAberto: { id: `amigo-${id}`, nome: `Amigo de ${id}` },
});
const casos = [
  {
    nome: "ordem do perfil",
    Componente: OrdemModulosModal,
    rede: salvarPerfil,
    campo: "ordemModulosAberta",
    iniciar: () => fireEvent.click(screen.getByRole("button", { name: /^Salvar/ })),
  },
  {
    nome: "depoimento",
    Componente: EscreverDepoimentoModal,
    rede: escrever,
    campo: "depoimentoAberto",
    iniciar: () => {
      fireEvent.change(screen.getByRole("textbox"), { target: { value: "Leitora incansável." } });
      fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    },
  },
  {
    nome: "denúncia",
    Componente: DenunciarModal,
    rede: denunciar,
    campo: "denunciaAberta",
    iniciar: () => {
      fireEvent.click(screen.getAllByRole("radio")[0]);
      fireEvent.click(screen.getByRole("button", { name: "Denunciar" }));
    },
  },
  {
    nome: "bloqueio",
    Componente: BloquearModal,
    rede: bloquearPessoa,
    campo: "bloqueioAberto",
    iniciar: () => fireEvent.click(screen.getByRole("button", { name: "Bloquear" })),
  },
];

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  useStore.setState({
    ...useStore.getInitialState(),
    user: { id: "A" },
    versaoDaSessao: 1,
    perfil: perfilDe("A"),
    bloquearPessoa,
    ...alvosDe("A"),
  });
});
afterEach(cleanup);

describe.each(casos)("resposta pendente: $nome", ({ Componente, rede, campo, iniciar }) => {
  it.each(["sucesso", "erro"])("%s de A não altera a tela de B", async (resultado) => {
    let resolver, recusar;
    rede.mockImplementationOnce(
      () =>
        new Promise((ok, erro) => {
          resolver = ok;
          recusar = erro;
        })
    );
    const telaA = render(<Componente />);
    iniciar();
    expect(rede).toHaveBeenCalledTimes(1);
    telaA.unmount();
    const alvoB = alvosDe("B");
    act(() => {
      useStore.getState().setUser({ id: "B" });
      useStore.setState({ perfil: perfilDe("B"), ...alvoB });
    });
    render(<Componente />);
    const versaoDepoimentos = useStore.getState().depoimentosVersao;
    await act(async () => {
      if (resultado === "sucesso") resolver(campo === "ordemModulosAberta" ? perfilDe("A") : true);
      // A ação de bloqueio devolve false na recusa; os demais serviços lançam.
      else if (campo === "bloqueioAberto") resolver(false);
      else recusar(new Error("Erro privado de A"));
    });
    expect(useStore.getState().perfil).toEqual(perfilDe("B"));
    expect(useStore.getState()[campo]).toEqual(alvoB[campo]);
    expect(useStore.getState().toast).toBeNull();
    expect(useStore.getState().depoimentosVersao).toBe(versaoDepoimentos);
    expect(screen.queryByText("Erro privado de A")).toBeNull();
  });

  it("a renovação da mesma conta permite concluir", async () => {
    let resolver;
    rede.mockImplementationOnce(() => new Promise((ok) => (resolver = ok)));
    render(<Componente />);
    iniciar();
    act(() => useStore.getState().setUser({ id: "A", email: "renovada@exemplo.com" }));
    await act(async () => resolver(campo === "ordemModulosAberta" ? perfilDe("A") : true));
    expect(useStore.getState()[campo]).toBeFalsy();
  });
});
