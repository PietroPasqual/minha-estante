import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";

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
import ConfiguracoesTab from "../../features/perfil/ConfiguracoesTab";

beforeEach(() => {
  useStore.setState({
    user: { id: "u1", email: "p@x.com", user_metadata: { display_name: "Pietro" } },
    perfil: { display_name: "Pietro" },
    obras: [],
    toast: null,
    streak: { atual: 7, hojeLido: true },
    // fixo em português — o jsdom dos testes fala "en-US", e o padrão
    // real do idioma vem do navegador (ver idiomaDoNavegador).
    idioma: "pt",
  });
});
afterEach(cleanup);

// ---------- Uma porta só para sair ----------
// O cabeçalho do PC tinha "Perfil" E "Sair" lado a lado; o celular nunca
// teve nenhum dos dois (são `desktop-only`) e quem sai, sai pelo Perfil,
// que o BottomNav abre. Eram dois caminhos para a mesma coisa, e o mais
// perigoso ficava a um dedo do outro.
//
// Os dois testes andam juntos de propósito: tirar o botão do cabeçalho
// só é seguro ENQUANTO o Perfil tiver o dele. Se alguém remover o de lá,
// é o segundo teste que cai — e não um usuário sem como sair da conta.
describe("sair da conta tem um caminho só", () => {
  it("o cabeçalho não oferece sair", () => {
    render(<Masthead />);
    expect(screen.queryByText(/^sair$/i)).toBeNull();
    // e o caminho que sobrou continua lá
    expect(screen.getByText(/perfil/i)).toBeTruthy();
  });

  it("e o Perfil oferece — que é o que torna o de cima dispensável", () => {
    render(<ConfiguracoesTab />);
    expect(screen.getByText(/sair da conta/i)).toBeTruthy();
  });
});
