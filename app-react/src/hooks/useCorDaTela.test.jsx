import { describe, it, expect, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { useStore } from "../store/useStore";
import { useCorDaTela } from "./useCorDaTela";

// ---------- de quem é a cor, e onde ela chega ----------
// A conta morava dentro da HomePage, e os modais do App — que nascem ao
// lado dela, fora do `#app-view` — saíam no vermelho do app qualquer que
// fosse a cor escolhida (a foto das estatísticas). Este arquivo guarda
// as duas metades: a regra de quem manda na cor, e o embrulho do App
// que a leva aos modais.

const cor = () => renderHook(() => useCorDaTela()).result.current;

describe("de quem é a cor da tela", () => {
  beforeEach(() =>
    useStore.setState({
      perfil: { cor_destaque: "preto" },
      aparencias: { u2: { cor: "oceano" }, u3: { cor: "jade" } },
      amigoAberto: null,
      amigoPerfilAberto: null,
    })
  );

  it("sem ninguém aberto, é a minha", () => {
    expect(cor()).toBe("preto");
  });

  it("com a estante de um amigo aberta, é a dele", () => {
    useStore.setState({ amigoAberto: { id: "u2", nome: "Ana" } });
    expect(cor()).toBe("oceano");
  });

  it("o perfil por cima ganha da estante por baixo", () => {
    useStore.setState({
      amigoAberto: { id: "u2", nome: "Ana" },
      amigoPerfilAberto: { id: "u3", nome: "Bia" },
    });
    expect(cor()).toBe("jade");
  });

  it("aparência que ainda não chegou é cor nenhuma, e não a minha", () => {
    useStore.setState({ amigoAberto: { id: "u9", nome: "Caio" } });
    expect(cor()).toBeUndefined();
  });
});

describe("os modais do App recebem a cor da tela", () => {
  const app = readFileSync(resolve(process.cwd(), "src/App.jsx"), "utf8");
  const abre = app.indexOf('style={{ display: "contents", ...estiloDeAcento(corDaTela) }}');
  const fecha = app.indexOf("</AnimatePresence>");

  it("existe o embrulho que declara a cor sem desenhar caixa", () => {
    expect(abre, "o embrulho dos modais sumiu do App.jsx").toBeGreaterThan(-1);
    expect(app).toContain("className={classeDeAcento(corDaTela)}");
  });

  // Os que abrem por cima da tela: todos DENTRO do embrulho.
  it.each([
    "<StatsModal",
    "<HistoricoModal",
    "<RoletaModal",
    "<GuiaModal",
    "<SessaoLeituraGlobal",
    "<EscolherObraFoco",
    "<OnboardingInicial",
  ])("%s nasce dentro do embrulho", (modal) => {
    const onde = app.indexOf(modal);
    expect(onde, `${modal} não está no App.jsx`).toBeGreaterThan(-1);
    expect(onde).toBeGreaterThan(abre);
    expect(onde).toBeLessThan(fecha);
  });
});
