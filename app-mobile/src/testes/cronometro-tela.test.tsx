import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import { PainelDoCronometro } from "@/componentes/Cronometro";
import { ProvedorDeTema } from "@/design/tema";
import {
  criarTimer,
  pausarTimer,
  reconciliarTimer,
  timerInativo,
  type Timer,
} from "@/nucleo/sessaoLeitura";

// ---------- o painel renderiza o que o cronômetro diz ----------
// O tempo na tela é DERIVADO: o painel recebe o timer e o `agora`, e não
// guarda contagem nenhuma. Estes testes renderizam de verdade e conferem o
// número, os botões de cada estado e o que cada toque chama.
const MIN = 60_000;

function montar(timer: Timer, agora = 0) {
  const chamadas: string[] = [];
  const iniciar = jest.fn(async () => true);
  render(
    <ProvedorDeTema>
      <PainelDoCronometro
        titulo="Tempo de leitura"
        tipo="leitura"
        timer={timer}
        agora={agora}
        iniciar={iniciar}
        pausar={() => chamadas.push("pausar")}
        retomar={() => chamadas.push("retomar")}
        acrescentar={() => chamadas.push("+5")}
        cancelar={() => chamadas.push("cancelar")}
      />
    </ProvedorDeTema>
  );
  return { chamadas, iniciar };
}

describe("o painel do cronômetro", () => {
  it("parado, oferece os valores rápidos da web", () => {
    const { iniciar } = montar(timerInativo());
    for (const rotulo of ["15 min", "25 min", "45 min"]) {
      expect(screen.getByLabelText(rotulo)).toBeTruthy();
    }
    fireEvent.press(screen.getByLabelText("25 min"));
    expect(iniciar).toHaveBeenCalledWith(25);
  });

  it("correndo, mostra o restante derivado do agora — 10 min depois de 25 são 15", () => {
    montar(criarTimer(25, 0)!, 10 * MIN);
    expect(screen.getByText("15:00")).toBeTruthy();
    expect(screen.getByLabelText("Tempo de leitura: 15:00")).toBeTruthy();
  });

  it("correndo, pausar, +5 e cancelar chamam o que devem", () => {
    const { chamadas } = montar(criarTimer(25, 0)!, MIN);
    fireEvent.press(screen.getByLabelText("Pausar"));
    fireEvent.press(screen.getByLabelText("+5 min"));
    fireEvent.press(screen.getByLabelText("Cancelar"));
    expect(chamadas).toEqual(["pausar", "+5", "cancelar"]);
  });

  it("pausado, o número para e o botão vira Retomar", () => {
    const pausado = pausarTimer(criarTimer(25, 0)!, 5 * MIN);
    const { chamadas } = montar(pausado, 5 * 60 * MIN);
    expect(screen.getByText("20:00")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Retomar"));
    expect(chamadas).toEqual(["retomar"]);
  });

  it("terminado, diz que terminou e reinicia com o primeiro valor rápido", () => {
    const { iniciar } = montar(reconciliarTimer(criarTimer(25, 0)!, 30 * MIN), 30 * MIN);
    expect(screen.getByText("Tempo concluído.")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Reiniciar"));
    expect(iniciar).toHaveBeenCalledWith(15);
  });

  it("o personalizado não inicia com campo vazio", () => {
    const { iniciar } = montar(timerInativo());
    fireEvent.press(screen.getByLabelText("Iniciar"));
    expect(iniciar).not.toHaveBeenCalled();
    fireEvent.changeText(screen.getByLabelText(/minutos personalizados/), "40");
    fireEvent.press(screen.getByLabelText("Iniciar"));
    expect(iniciar).toHaveBeenCalledWith("40");
  });

  it("o campo dos minutos tem largura própria e não empurra o Iniciar em tela estreita", () => {
    montar(timerInativo());
    const campo = StyleSheet.flatten(screen.getByLabelText(/minutos personalizados/).props.style);
    expect(campo.width).toBe(88);
  });
});
