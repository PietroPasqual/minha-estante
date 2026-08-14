import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("../../services/statsService", () => ({
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  inicioSemana: (d) => d,
}));

import { useStore } from "../../store/useStore";
import Masthead from "../Masthead";
import { TITULO_PADRAO } from "../../lib/titulos";

const base = {
  user: { id: "u1" },
  obras: [],
  amizades: [],
  grupos: [],
  streak: { atual: 0, hojeLido: false },
  marcoNovo: null,
  idioma: "pt",
  secao: "estante",
};

const montar = (perfil) => {
  useStore.setState({ ...base, perfil });
  return render(<Masthead />);
};

const selo = () => document.querySelector(".user-badge-label");
const nome = () => document.querySelector("#user-name");

afterEach(cleanup);

// ---------- "LEITOR LEITOR" ----------
// O nome cai para "Leitor" quando ninguém definiu um, e "Leitor" é
// TAMBÉM o título padrão. O cabeçalho de quem acabou de criar conta
// mostrava a mesma palavra duas vezes, lado a lado.
//
// Nenhum teste tinha como pegar isso, e não por descuido: cada metade
// está correta sozinha — o nome certo, o título certo. É o PAR que não
// diz nada, e só aparece quando alguém desenha a tela e olha.
describe("o selo não repete o nome", () => {
  it("some quando o nome caiu para o padrão", () => {
    montar({ user_id: "u1", titulo: null });
    expect(nome().textContent).toBe(TITULO_PADRAO);
    expect(selo(), 'o cabeçalho mostraria "LEITOR LEITOR"').toBeNull();
  });

  it("some também quando a pessoa se chama igual ao título", () => {
    // diferença só de caixa: o CSS desenha o selo em maiúsculas, então
    // na tela as duas palavras são idênticas
    montar({ user_id: "u1", display_name: "leitor", titulo: null });
    expect(selo()).toBeNull();
  });

  // O outro lado, e o que mataria um conserto preguiçoso do tipo
  // "esconder o selo quando o título for o padrão": quem tem nome
  // próprio PRECISA continuar vendo o selo.
  it("continua aparecendo para quem tem nome próprio", () => {
    montar({ user_id: "u1", display_name: "Henrique", titulo: null });
    expect(selo(), "o selo sumiu de quem tem nome").not.toBeNull();
    expect(selo().textContent).toBe(TITULO_PADRAO);
    expect(nome().textContent).toBe("Henrique");
  });

  it("e para quem escolheu um título conquistado", () => {
    useStore.setState({ ...base, perfil: { user_id: "u1", display_name: "Leitor" } });
    cleanup();
    montar({ user_id: "u1", display_name: "Pietro", titulo: "Colecionador" });
    // sem as 10 obras o direito cai para o padrão — o que importa aqui é
    // que o selo continua na tela
    expect(selo()).not.toBeNull();
  });
});
