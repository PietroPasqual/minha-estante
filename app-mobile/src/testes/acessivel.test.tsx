import { render, screen } from "@testing-library/react-native";
import { ActivityIndicator, Pressable, Switch, Text, TextInput, View } from "react-native";

import { semNome } from "@/testes/acessivel";

// ---------- o ajudante acha o que deve achar (Passo 14e, ADR 0052) ----------
// A varredura roda depois de todo caso desenhado (preparar.ts). Ela só
// vale se acusar de verdade: estes casos são o controle positivo dela. A
// tela é desmontada aqui mesmo, para a varredura do fim do caso não acusar
// de novo o que o caso desenhou de propósito.
const achados = (no: React.ReactElement) => {
  render(no);
  const r = semNome(screen.root);
  screen.unmount();
  return r;
};

describe("acusa", () => {
  it("o botão que só tem um ícone", () => {
    expect(
      achados(
        <Pressable accessibilityRole="button" onPress={() => {}}>
          <View />
        </Pressable>
      )
    ).toEqual(["button (View)"]);
  });

  it("o botão ocupado que só tem a roda (o defeito do ADR 0050)", () => {
    expect(
      achados(
        <Pressable accessibilityRole="button" onPress={() => {}}>
          <ActivityIndicator />
        </Pressable>
      )
    ).toHaveLength(1);
  });

  it("o rótulo em branco, mesmo com texto dentro: o rótulo toma o lugar dele", () => {
    expect(
      achados(
        <Pressable accessibilityRole="link" accessibilityLabel="  " onPress={() => {}}>
          <Text>Termos</Text>
        </Pressable>
      )
    ).toEqual(["link (View)"]);
  });

  it("o texto só de espaços", () => {
    expect(
      achados(
        <Pressable accessibilityRole="button" onPress={() => {}}>
          <Text> </Text>
        </Pressable>
      )
    ).toEqual(["button (View)"]);
  });

  it("o que se esconde só num dos sistemas: o outro ainda anuncia", () => {
    expect(
      achados(
        <View>
          <View accessibilityElementsHidden>
            <Pressable accessibilityRole="button" onPress={() => {}} />
          </View>
          <View importantForAccessibility="no-hide-descendants">
            <Pressable accessibilityRole="button" onPress={() => {}} />
          </View>
        </View>
      )
    ).toHaveLength(2);
  });

  it("o campo de texto sem rótulo, mesmo com a dica", () => {
    expect(achados(<TextInput placeholder="Seu e-mail" />)).toEqual(["campo de texto"]);
  });

  it("o interruptor sem rótulo", () => {
    expect(achados(<Switch value onValueChange={() => {}} />)).toHaveLength(1);
  });

  it("a caixa de marcar e o rádio sem nome", () => {
    expect(
      achados(
        <View>
          <Pressable accessibilityRole="checkbox" onPress={() => {}} />
          <Pressable accessibilityRole="radio" onPress={() => {}} />
        </View>
      )
    ).toEqual(["checkbox (View)", "radio (View)"]);
  });
});

describe("deixa passar", () => {
  it("o nome que vem do rótulo, ou do texto de dentro", () => {
    expect(
      achados(
        <View>
          <Pressable accessibilityRole="button" accessibilityLabel="Fechar" onPress={() => {}}>
            <View />
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => {}}>
            <Text>
              Ver <Text>3</Text> obras
            </Text>
          </Pressable>
          <TextInput accessibilityLabel="E-mail" />
          <Switch accessibilityLabel="Vibrar" value onValueChange={() => {}} />
        </View>
      )
    ).toEqual([]);
  });

  it("o que está escondido do leitor de tela nos dois sistemas", () => {
    expect(
      achados(
        <View>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Pressable accessibilityRole="button" onPress={() => {}} />
          </View>
          <View aria-hidden>
            <Pressable accessibilityRole="button" onPress={() => {}} />
          </View>
        </View>
      )
    ).toEqual([]);
  });

  it("o que não se toca", () => {
    expect(
      achados(
        <View accessibilityRole="header">
          <View />
        </View>
      )
    ).toEqual([]);
  });

  it("a tela vazia", () => {
    expect(semNome(null)).toEqual([]);
  });
});
