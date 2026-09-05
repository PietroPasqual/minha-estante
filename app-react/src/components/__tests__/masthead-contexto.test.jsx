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
import { TAG_ARQUIVO } from "../../lib/arquivo";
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

// ---------- o nome da seção saiu do cabeçalho ----------
// Ele dizia "ESTANTE" em caixa alta, e a 20px dali o rail marcava um
// item "Estante" com tinta invertida — a mesma informação duas vezes, e
// a segunda ocupando uma linha inteira da faixa. O dono olhou a tela e
// mandou tirar; em toda largura em que esta linha aparece existe uma
// navegação que já marca o destino aberto, com a palavra escrita (o rail
// acima de 1200px, os botões do cabeçalho entre 560 e 1200).
//
// O que ficou é a contagem, que é a metade que a navegação NÃO diz.
describe("o contexto do cabeçalho", () => {
  it("na estante diz quantas obras, e só isso", () => {
    montar({ obras: [obra("1"), obra("2"), obra("3")] });
    render(<Masthead />);
    expect(contexto().textContent.trim()).toBe("3 obras");
  });

  it("não repete o nome da seção que a navegação já marca", () => {
    montar({ obras: [obra("1")] });
    render(<Masthead />);
    expect(contexto().textContent).not.toMatch(/estante/i);
  });

  it("uma obra é 'obra', não 'obras'", () => {
    montar({ obras: [obra("1")] });
    render(<Masthead />);
    expect(contexto().textContent.trim()).toBe("1 obra");
  });

  // A contagem conta o mesmo conjunto que a lista desenha. Se somasse as
  // arquivadas, ela diria um número que a tela abaixo não confirma.
  it("obra arquivada não entra na conta", () => {
    montar({
      // Arquivar é uma TAG reservada, não uma coluna — ver `lib/arquivo.js`.
      obras: [obra("1"), obra("2", { tags: [TAG_ARQUIVO] })],
    });
    render(<Masthead />);
    expect(contexto().textContent.trim()).toBe("1 obra");
  });

  // Sem o nome da seção, nas outras três a linha não teria conteúdo
  // nenhum — e um parágrafo vazio ainda ocupa a margem que o CSS lhe dá.
  it.each(["social", "alta", "perfil"])("em %s a linha não existe", (secao) => {
    montar({ secao, obras: [obra("1")] });
    render(<Masthead />);
    expect(contexto()).toBeNull();
  });
});
