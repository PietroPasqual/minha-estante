import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import {
  CronometroDaSessao,
  FolhaDePreferencias,
  type AcoesDoCronometro,
  type ModoDoCronometro,
} from "@/componentes/Cronometro";
import { ProvedorDeTema } from "@/design/tema";
import { cores } from "@/design/tokens";
import {
  criarTimer,
  pausarTimer,
  reconciliarTimer,
  timerInativo,
  type EstadoDaSessao,
  type Timer,
} from "@/nucleo/sessaoLeitura";

jest.mock(
  "react-native-safe-area-context",
  () =>
    (
      jest.requireActual("react-native-safe-area-context/jest/mock") as {
        default: Record<string, unknown>;
      }
    ).default
);

// ---------- o cartão único renderiza o que os cronômetros dizem ----------
// O tempo na tela é DERIVADO: o cartão recebe a sessão e o `agora`, e não
// guarda contagem nenhuma. Os dois cronômetros continuam independentes na
// máquina; o cartão mostra o que está em cena (`cronometroEmCena`, por
// vetor) e cada toque chama a ação do modo certo (ADR 0085).
const MIN = 60_000;

type Sessao = { estado: EstadoDaSessao; limiteLeitura: Timer; cronometroPausa: Timer };

const parada = (extras: Partial<Sessao> = {}): Sessao => ({
  estado: "lendo",
  limiteLeitura: timerInativo(),
  cronometroPausa: timerInativo(),
  ...extras,
});

function montar(sessao: Sessao, agora = 0) {
  const chamadas: string[] = [];
  const iniciar = jest.fn(async (_modo: ModoDoCronometro, _minutos: number | string) => true);
  const acoes: AcoesDoCronometro = {
    iniciar,
    pausar: (modo) => chamadas.push(`pausar ${modo}`),
    retomar: (modo) => chamadas.push(`retomar ${modo}`),
    acrescentar: (modo) => chamadas.push(`+5 ${modo}`),
    cancelar: (modo) => chamadas.push(`cancelar ${modo}`),
  };
  render(
    <ProvedorDeTema>
      <CronometroDaSessao sessao={sessao} agora={agora} acoes={acoes} />
    </ProvedorDeTema>
  );
  return { chamadas, iniciar };
}

// A barra é desenho (escondida do leitor de tela): a parte cheia é a filha.
const preenchimento = () => {
  const cheia = screen.getByTestId("barra-do-cronometro", { includeHiddenElements: true })
    .children[0];
  if (!cheia || typeof cheia === "string") throw new Error("a barra não tem a parte cheia");
  return StyleSheet.flatten(cheia.props.style);
};

describe("parado: um cartão, dois modos", () => {
  it("o Foco vem marcado, com 15, 25 e 45 min", () => {
    const { iniciar } = montar(parada());
    // O grupo não é um elemento só (senão os dois rádios sumiriam dentro
    // dele): ele dá o nome e o papel aos dois.
    expect(screen.getByLabelText("Tipo de cronômetro").props.accessibilityRole).toBe("radiogroup");
    expect(screen.getByRole("radio", { name: "Foco" }).props.accessibilityState).toMatchObject({
      checked: true,
    });
    for (const rotulo of ["15 min", "25 min", "45 min"]) {
      expect(screen.getByLabelText(rotulo)).toBeTruthy();
    }
    fireEvent.press(screen.getByLabelText("25 min"));
    expect(iniciar).toHaveBeenCalledWith("foco", 25);
  });

  it("a Pausa troca os valores para 5, 10 e 15 min", () => {
    const { iniciar } = montar(parada());
    fireEvent.press(screen.getByRole("radio", { name: "Pausa" }));
    expect(screen.getByRole("radio", { name: "Pausa" }).props.accessibilityState).toMatchObject({
      checked: true,
    });
    for (const rotulo of ["5 min", "10 min", "15 min"]) {
      expect(screen.getByLabelText(rotulo)).toBeTruthy();
    }
    expect(screen.queryByLabelText("45 min")).toBeNull();
    fireEvent.press(screen.getByLabelText("10 min"));
    expect(iniciar).toHaveBeenCalledWith("pausa", 10);
  });

  it("'Outro' mostra o campo só a quem pede, e vazio não inicia", async () => {
    const { iniciar } = montar(parada());
    expect(screen.queryByLabelText(/minutos personalizados/)).toBeNull();
    fireEvent.press(screen.getByLabelText("Outro"));
    expect(screen.getByLabelText("Outro").props.accessibilityState).toMatchObject({
      expanded: true,
    });
    fireEvent.press(screen.getByLabelText("Iniciar"));
    expect(iniciar).not.toHaveBeenCalled();
    fireEvent.changeText(screen.getByLabelText("Foco: minutos personalizados, até 720"), "40");
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Iniciar"));
    });
    expect(iniciar).toHaveBeenCalledWith("foco", "40");
    // Começou: o campo recolhe.
    expect(screen.queryByLabelText(/minutos personalizados/)).toBeNull();
  });

  it("o campo dos minutos tem largura própria e não empurra o Iniciar em tela estreita", () => {
    montar(parada());
    fireEvent.press(screen.getByLabelText("Outro"));
    const campo = StyleSheet.flatten(screen.getByLabelText(/minutos personalizados/).props.style);
    expect(campo.width).toBe(88);
  });

  it("trocar de modo fecha o 'Outro' aberto", () => {
    montar(parada());
    fireEvent.press(screen.getByLabelText("Outro"));
    fireEvent.press(screen.getByRole("radio", { name: "Pausa" }));
    expect(screen.queryByLabelText(/minutos personalizados/)).toBeNull();
  });
});

describe("correndo: a contagem grande", () => {
  it("mostra o restante derivado do agora — 10 min depois de 25 são 15 — e a hora do fim", () => {
    montar(parada({ limiteLeitura: criarTimer(25, 0)! }), 10 * MIN);
    expect(screen.getByTestId("cronometro-correndo")).toBeTruthy();
    expect(screen.getByText("15:00")).toBeTruthy();
    expect(screen.getByLabelText("Foco: 15:00")).toBeTruthy();
    // 25 min depois da época, no fuso dos testes (São Paulo, UTC−3).
    expect(screen.getByText("termina 21:25")).toBeTruthy();
    // Correndo, o cartão não oferece começar outro.
    expect(screen.queryByLabelText("Tipo de cronômetro")).toBeNull();
  });

  it("a barra esvazia com o tempo, vermelha no foco", () => {
    montar(parada({ limiteLeitura: criarTimer(25, 0)! }), 10 * MIN);
    expect(preenchimento()).toMatchObject({ width: "60%", backgroundColor: cores.claro.red });
  });

  it("pausar, +5 e cancelar chamam o que devem, no modo do cartão", () => {
    const { chamadas } = montar(parada({ limiteLeitura: criarTimer(25, 0)! }), MIN);
    fireEvent.press(screen.getByLabelText("Pausar"));
    fireEvent.press(screen.getByLabelText("+5 min"));
    fireEvent.press(screen.getByLabelText("Cancelar"));
    expect(chamadas).toEqual(["pausar foco", "+5 foco", "cancelar foco"]);
  });

  it("pausado, o número para, a hora do fim some e o botão vira Retomar", () => {
    const pausado = pausarTimer(criarTimer(25, 0)!, 5 * MIN);
    const { chamadas } = montar(parada({ limiteLeitura: pausado }), 5 * 60 * MIN);
    expect(screen.getByText("20:00")).toBeTruthy();
    expect(screen.getByLabelText("Foco: 20:00, pausado")).toBeTruthy();
    expect(screen.getByText("em pausa")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Retomar"));
    expect(chamadas).toEqual(["retomar foco"]);
  });

  it("no intervalo, a pausa ocupa o cartão, azul, e os botões falam com ela", () => {
    const sessao = parada({
      estado: "intervalo",
      limiteLeitura: pausarTimer(criarTimer(25, 0)!, 5 * MIN),
      cronometroPausa: criarTimer(5, 5 * MIN)!,
    });
    const { chamadas } = montar(sessao, 6 * MIN);
    expect(screen.getByLabelText("Pausa: 04:00")).toBeTruthy();
    expect(preenchimento()).toMatchObject({ width: "80%", backgroundColor: cores.claro.blue });
    fireEvent.press(screen.getByLabelText("+5 min"));
    fireEvent.press(screen.getByLabelText("Cancelar"));
    expect(chamadas).toEqual(["+5 pausa", "cancelar pausa"]);
  });
});

describe("terminado: o passo seguinte a um toque", () => {
  it("acabado o foco, oferece a pausa de 5 min ou mais 5 de leitura", () => {
    const { iniciar } = montar(
      parada({ limiteLeitura: reconciliarTimer(criarTimer(25, 0)!, 30 * MIN) }),
      30 * MIN
    );
    expect(screen.getByText("Tempo de foco concluído.")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Fazer pausa de 5 min"));
    expect(iniciar).toHaveBeenLastCalledWith("pausa", 5);
    fireEvent.press(screen.getByLabelText("+5 min de leitura"));
    expect(iniciar).toHaveBeenLastCalledWith("foco", 5);
    // E os valores rápidos continuam ali, para outro foco.
    expect(screen.getByLabelText("25 min")).toBeTruthy();
  });

  it("acabada a pausa, diz para voltar quando quiser", () => {
    montar(
      parada({
        estado: "pausado",
        cronometroPausa: reconciliarTimer(criarTimer(5, 0)!, 6 * MIN),
      }),
      6 * MIN
    );
    expect(screen.getByText("Pausa concluída. Volte quando estiver pronto.")).toBeTruthy();
    expect(screen.queryByText("Tempo de foco concluído.")).toBeNull();
  });
});

describe("a folha das preferências", () => {
  function abrirFolha(visivel = true) {
    const aoMudar = jest.fn();
    const aoFechar = jest.fn();
    render(
      <ProvedorDeTema>
        <FolhaDePreferencias
          visivel={visivel}
          preferencias={{ som: false, vibrar: true, telaAcesa: false }}
          aoMudar={aoMudar}
          aoFechar={aoFechar}
        />
      </ProvedorDeTema>
    );
    return { aoMudar, aoFechar };
  }

  it("os três interruptores de 'ao terminar' moram nela", () => {
    const { aoMudar } = abrirFolha();
    expect(screen.getByRole("header", { name: "Preferências da sessão" })).toBeTruthy();
    expect(screen.getByLabelText("Tocar som").props.value).toBe(false);
    expect(screen.getByLabelText("Vibrar").props.value).toBe(true);
    fireEvent(screen.getByLabelText("Vibrar"), "valueChange", false);
    fireEvent(screen.getByLabelText("Manter a tela acesa"), "valueChange", true);
    expect(aoMudar.mock.calls).toEqual([
      ["vibrar", false],
      ["telaAcesa", true],
    ]);
  });

  it("'Pronto' e o véu fecham a folha", () => {
    const { aoFechar } = abrirFolha();
    fireEvent.press(screen.getByLabelText("Pronto"));
    // O véu é só para o dedo: o leitor de tela fica preso na folha
    // (`accessibilityViewIsModal`) e fecha pelo "Pronto" ou pelo gesto.
    fireEvent.press(
      screen.getByLabelText("Fechar as preferências", { includeHiddenElements: true })
    );
    expect(aoFechar).toHaveBeenCalledTimes(2);
  });

  it("fechada, não desenha nada", () => {
    abrirFolha(false);
    expect(screen.queryByLabelText("Vibrar")).toBeNull();
  });
});
