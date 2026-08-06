import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

// O componente lê uma constante calculada no import do módulo, então
// cada caso precisa remontar o módulo com um valor diferente — daí o
// resetModules + import dinâmico em vez de um mock só no topo.
async function montar(semCredenciais) {
  vi.resetModules();
  vi.doMock("../../lib/supabase", () => ({ semCredenciais, sb: {} }));
  const { default: AvisoConfig } = await import("../AvisoConfig");
  render(<AvisoConfig />);
}

afterEach(() => {
  cleanup();
  vi.doUnmock("../../lib/supabase");
});

// O site foi ao ar uma vez sem as variáveis de ambiente: o cliente
// apontava para um domínio inexistente e o login falhava com "Failed to
// fetch", sem nada na tela explicando. O motivo real só estava no
// console. Este aviso existe para isso não se repetir.
describe("aviso de app sem configuração", () => {
  it("aparece quando faltam as credenciais, dizendo o que fazer", async () => {
    await montar(true);
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByText(/App sem configuração/i)).toBeTruthy();
    expect(screen.getByText("VITE_SUPABASE_URL")).toBeTruthy();
    expect(screen.getByText("VITE_SUPABASE_ANON_KEY")).toBeTruthy();
  });

  // O aviso é montado no main.jsx, fora do App: se ele desenhasse algo no
  // caso normal, apareceria em TODA tela do app para todo mundo.
  it("não desenha nada quando está tudo configurado", async () => {
    await montar(false);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(document.body.textContent).toBe("");
  });

  // Quem cai nessa tela precisa saber que salvar no painel não basta:
  // o Vite embute os valores no build.
  it("avisa que a variável só vale depois de um deploy novo", async () => {
    await montar(true);
    expect(screen.getByText(/deploy novo/i)).toBeTruthy();
  });
});
