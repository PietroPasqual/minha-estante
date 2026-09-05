import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("../../services/perfilService", () => ({
  buscarPerfil: vi.fn(async () => null),
  salvarPerfil: vi.fn(async (id, c) => c),
  atualizarConta: vi.fn(async () => {}),
  nickDisponivel: vi.fn(async () => true),
  conferirSenha: vi.fn(async () => true),
  alternarEstantePublica: vi.fn(async () => ({})),
  salvarInscricaoPush: vi.fn(async () => {}),
}));
vi.mock("../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));

import { useStore } from "../../store/useStore";
import Masthead from "../Masthead";

const obra = (id, extra = {}) => ({
  id,
  name: `Obra ${id}`,
  status: "lendo",
  tags: [],
  arquivada_em: null,
  ...extra,
});

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "u1", email: "p@x.com", user_metadata: { display_name: "Pietro" } },
    perfil: { display_name: "Pietro" },
    obras: [],
    amizades: [],
    grupos: [],
    toast: null,
    streak: { atual: 0, hojeLido: false },
    secao: "lib",
    idioma: "pt",
    ...p,
  });

afterEach(cleanup);

const contexto = () => document.querySelector(".mast-contexto");

// ---------- a linha de contexto do cabeçalho não existe mais ----------
// Ela dizia o NOME da seção aberta e a contagem de obras. As duas
// metades saíram, e por motivos diferentes:
//
// O nome, porque em toda largura em que a linha aparecia já havia uma
// navegação marcando o destino aberto com a palavra escrita — o rail
// acima de 1200px, os botões do próprio cabeçalho entre 560 e 1200.
//
// A contagem, porque era a TERCEIRA cópia. Numa foto do monitor,
// "40 obras" aparecia aqui, de novo na barra de trabalho logo abaixo do
// campo de busca, e uma terceira vez na aba "TODOS 40". As duas de baixo
// ficam ao lado do que contam; esta ficava numa faixa à parte, longe da
// lista, e era a única das três que ninguém tinha pedido.
//
// Este arquivo nasceu no commit anterior guardando a versão com a
// contagem. Mudou junto com a decisão, no commit que a mudou: guardar a
// ausência é o que impede a linha de voltar por engano.
describe("o contexto do cabeçalho", () => {
  it.each(["lib", "social", "alta", "perfil"])("em %s a linha não existe", (secao) => {
    montar({ secao, obras: [obra("1"), obra("2")] });
    render(<Masthead />);
    expect(contexto()).toBeNull();
  });

  // A contagem não some do app — ela some DESTE lugar. Quem a quiser tem
  // dois lugares a menos de 200px de distância, e os dois estão ao lado
  // da lista que contam. Esta asserção é sobre o cabeçalho e só ele.
  it("o cabeçalho não conta obras em lugar nenhum", () => {
    montar({ obras: [obra("1"), obra("2"), obra("3")] });
    const { container } = render(<Masthead />);
    expect(container.textContent).not.toMatch(/\d+\s+obras?/i);
  });
});
