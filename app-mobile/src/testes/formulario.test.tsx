import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import { AvisoDoFormulario, Campo } from "@/componentes/Formulario";
import { ProvedorDeTema } from "@/design/tema";
import { borda, cores, familias } from "@/design/tokens";

const comTema = (no: React.ReactElement) => render(<ProvedorDeTema>{no}</ProvedorDeTema>);

describe("o campo dos formulários", () => {
  it("com o foco, a borda e o rótulo ficam vermelhos sem mudar a espessura", () => {
    const aoFocar = jest.fn();
    const aoSair = jest.fn();
    comTema(<Campo rotulo="E-mail" onFocus={aoFocar} onBlur={aoSair} />);
    const estiloDoCampo = () => StyleSheet.flatten(screen.getByLabelText("E-mail").props.style);
    const corDoRotulo = () => StyleSheet.flatten(screen.getByText("E-mail").props.style).color;

    expect(estiloDoCampo()).toMatchObject({
      borderColor: cores.claro.ink,
      borderWidth: borda.padrao,
    });
    expect(corDoRotulo()).toBe(cores.claro.ink);

    fireEvent(screen.getByLabelText("E-mail"), "focus");
    expect(estiloDoCampo()).toMatchObject({
      borderColor: cores.claro.red,
      borderWidth: borda.padrao,
    });
    expect(corDoRotulo()).toBe(cores.claro.red);
    expect(aoFocar).toHaveBeenCalledTimes(1);

    fireEvent(screen.getByLabelText("E-mail"), "blur");
    expect(estiloDoCampo().borderColor).toBe(cores.claro.ink);
    expect(corDoRotulo()).toBe(cores.claro.ink);
    expect(aoSair).toHaveBeenCalledTimes(1);
  });
});

describe("o aviso do formulário", () => {
  it("o erro vem numa caixa com a faixa e a borda vermelhas, e o texto na tinta", () => {
    comTema(<AvisoDoFormulario texto="As senhas não conferem." erro />);
    expect(screen.getByRole("alert").props.children).toBe("As senhas não conferem.");
    expect(StyleSheet.flatten(screen.getByRole("alert").props.style)).toMatchObject({
      color: cores.claro.ink,
      fontFamily: familias.corpoSemibold,
    });
    expect(StyleSheet.flatten(screen.getByTestId("aviso-do-formulario").props.style)).toMatchObject(
      {
        borderWidth: borda.fina,
        borderColor: cores.claro.red,
        backgroundColor: cores.claro.msgMineBg,
      }
    );
    expect(
      StyleSheet.flatten(
        screen.getByTestId("faixa-do-aviso-do-formulario", { includeHiddenElements: true }).props
          .style
      )
    ).toMatchObject({ width: 4, backgroundColor: cores.claro.red });
  });

  it("o salvo vem com a faixa verde, sem ser anunciado como alerta", () => {
    comTema(<AvisoDoFormulario texto="Salvo." erro={false} />);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(StyleSheet.flatten(screen.getByTestId("aviso-do-formulario").props.style)).toMatchObject(
      {
        borderColor: cores.claro.contorno,
        backgroundColor: cores.claro.surface2,
      }
    );
    expect(
      StyleSheet.flatten(
        screen.getByTestId("faixa-do-aviso-do-formulario", { includeHiddenElements: true }).props
          .style
      ).backgroundColor
    ).toBe(cores.claro.green);
  });

  it("sem texto, não ocupa lugar", () => {
    comTema(<AvisoDoFormulario texto={null} erro />);
    expect(screen.queryByTestId("aviso-do-formulario")).toBeNull();
  });
});
