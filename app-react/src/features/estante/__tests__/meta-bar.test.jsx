import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import MetaBar from "../MetaBar";
import { useStore } from "../../../store/useStore";

// Sábado 15/08/2026, meio-dia: faltam 2 dias para a virada de segunda.
const SABADO = new Date(2026, 7, 15, 12);

const montar = (meta) => {
  useStore.setState({ meta: { semana: "2026-08-10", ...meta }, mostrarToast: () => {} });
  return render(<MetaBar />);
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(SABADO);
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

// ---------- o rodapé existe porque "12 / 30" não basta ----------
// O mesmo 12 de 30 é folga na terça e é aviso no domingo. O que a pessoa
// usa para decidir se abre mais um capítulo hoje é o par: quanto falta e
// quanto tempo resta.
describe("a barra da meta diz o que fazer com o número", () => {
  // ---------- a palavra "capítulos" saiu, e o número não ----------
  // As duas asserções diziam "faltam 18 capítulos" e "falta 1 capítulo",
  // e descreviam o código com fidelidade. O que elas não conferiam é se
  // a palavra era VERDADE: o `registrarLeitura(qtd)` soma quantidade
  // crua, sem tipo, então esses 18 podem ser 18 episódios, ou um filme
  // de duas horas contado como 1. O `functions/previa.js` recusa a mesma
  // soma, com o motivo escrito.
  //
  // O número continua o mesmo — ninguém teve o placar mexido —, e o
  // plural continua sendo conferido, que era a outra metade do que estes
  // dois testes guardavam.
  it("mostra quanto ainda falta", () => {
    montar({ alvo: 30, lidos: 12 });
    expect(screen.getByText("faltam 18")).toBeTruthy();
  });

  it("no singular, não diz 'faltam 1'", () => {
    montar({ alvo: 30, lidos: 29 });
    expect(screen.getByText("falta 1")).toBeTruthy();
  });

  // O rodapé não pode voltar a afirmar unidade nenhuma: é a asserção que
  // faltava, e é ela que faz este item ficar de pé quando alguém achar
  // que "faltam 18" está incompleto e reescrever a frase.
  it("e não afirma unidade nenhuma", () => {
    montar({ alvo: 30, lidos: 12 });
    expect(screen.queryByText(/capítulo|episódio|página|minuto/i)).toBeNull();
  });

  it("mostra os dias que restam até a virada", () => {
    montar({ alvo: 30, lidos: 12 });
    expect(screen.getByText("2 dias")).toBeTruthy();
  });

  // Domingo à noite ainda dá para ler: "0 dias" seria mentira, e "1 dia"
  // no singular soaria como um dia inteiro pela frente.
  it("no fim da semana fala 'último dia'", () => {
    vi.setSystemTime(new Date(2026, 7, 16, 20));
    montar({ alvo: 30, lidos: 12 });
    expect(screen.getByText("último dia")).toBeTruthy();
  });

  it("batida a meta, troca a cobrança por comemoração", () => {
    montar({ alvo: 30, lidos: 30 });
    expect(screen.getByText("Meta batida!")).toBeTruthy();
    expect(screen.queryByText(/faltam/)).toBeNull();
  });

  // Passar do alvo não pode virar "faltam -3 capítulos" nem estourar a
  // barra: o `lidos` continua subindo depois que a meta é batida.
  it("passar do alvo continua sendo meta batida", () => {
    const { container } = montar({ alvo: 30, lidos: 33 });
    expect(screen.getByText("Meta batida!")).toBeTruthy();
    expect(container.querySelector(".meta-fill").style.width).toBe("100%");
  });
});

// ---------- o alvo de toque ----------
// O lápis sozinho dava 14px, e é a única porta para mudar a meta. Agora
// o botão é o número inteiro.
describe("mudar a meta", () => {
  it("tocar no número abre a edição", () => {
    const { container } = montar({ alvo: 30, lidos: 12 });
    fireEvent.click(screen.getByRole("button", { name: /Meta: 12 de 30/ }));
    expect(container.querySelector(".meta-input")).toBeTruthy();
  });

  it("o número faz parte do botão, e não só o ícone", () => {
    montar({ alvo: 30, lidos: 12 });
    expect(screen.getByRole("button", { name: /Meta: 12 de 30/ }).textContent).toContain("12 / 30");
  });
});
