import { render, screen } from "@testing-library/react-native";
import { Switch } from "react-native";

import { Interruptor } from "@/componentes/Interruptor";
import { ProvedorDeTema } from "@/design/tema";
import { cores, type NomeDeTema } from "@/design/tokens";

// ---------- o interruptor do site ----------
// As cores que o `contraste.test` mede são as que o componente aplica: o
// trilho na `contorno` e a bolinha na tinta, desligado; o vermelho e a cor
// sobre ele, ligado. Os dois temas, porque o defeito era de um tema só de
// cada vez (a bolinha no papel sumia no escuro; o trilho, no claro).
const props = () =>
  screen.UNSAFE_getByType(Switch).props as {
    trackColor: { false: string; true: string };
    thumbColor: string;
    ios_backgroundColor: string;
  };

describe.each(["claro", "escuro"] as NomeDeTema[])("o interruptor no tema %s", (tema) => {
  const cor = cores[tema];
  const montar = (valor: boolean) =>
    render(
      <ProvedorDeTema escolhaInicial={tema}>
        <Interruptor value={valor} onValueChange={() => {}} accessibilityLabel="Vibrar" />
      </ProvedorDeTema>
    );

  it("desligado: o trilho na contorno e a bolinha na tinta", () => {
    montar(false);
    expect(props().trackColor.false).toBe(cor.contorno);
    expect(props().ios_backgroundColor).toBe(cor.contorno);
    expect(props().thumbColor).toBe(cor.ink);
  });

  it("ligado: o trilho no vermelho e a bolinha na cor sobre ele", () => {
    montar(true);
    expect(props().trackColor.true).toBe(cor.red);
    expect(props().thumbColor).toBe(cor.sobreRed);
  });

  it("o nome e o estado chegam ao leitor de tela", () => {
    montar(true);
    expect(screen.getByRole("switch", { name: "Vibrar" })).toBeTruthy();
  });
});
