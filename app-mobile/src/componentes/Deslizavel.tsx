import * as Haptics from "expo-haptics";
import { useRef, useState, type ReactNode } from "react";
import { Animated, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";

import { useMovimentoReduzido } from "@/design/acessibilidade";
import { espaco, familias, raio } from "@/design/tokens";
import {
  deslocamento,
  ladoAoSoltar,
  ladoDe,
  limiarDo,
  pegaODeslize,
  type Lado,
  type LadosComAcao,
} from "@/nucleo/deslize";

export type AcaoDoDeslize = {
  // o que aparece atrás do cartão, e diz o que vai acontecer ao soltar
  rotulo: string;
  fundo: string;
  tinta: string;
  aoSoltar: () => void;
};

// ---------- o cartão que desliza (Passo 16w, ADR 0072) ----------
// Com o sistema de toque do próprio React Native, e não com o
// `react-native-gesture-handler` e o `reanimated`: os dois estão no
// package.json, mas nenhum era importado, e o primeiro `import` traria o
// JavaScript deles para dentro do bundle, que tem teto (orcamento.json).
// Um cartão que segue o dedo e volta não precisa de mais do que isto.
//
// ---------- o toque continua sendo do cartão ----------
// O gesto só é pego depois de o dedo andar de lado (`pegaODeslize`). Até
// lá, o abrir, a estrela e o +1 de dentro recebem o toque como sempre, e
// segurar continua entrando na seleção. Quando o cartão pega, ele não
// devolve o gesto à lista no meio do caminho.
//
// ---------- todo gesto tem outro caminho ----------
// A direita é o mesmo +1 do botão; a esquerda tem a ação acessível do
// cartão e a barra da seleção. Quem não arrasta não perde nada.
export function Deslizavel({
  direita,
  esquerda,
  testID,
  children,
}: {
  direita: AcaoDoDeslize | null;
  esquerda: AcaoDoDeslize | null;
  testID?: string;
  children: ReactNode;
}) {
  const reduzido = useMovimentoReduzido();
  // Num `useState`, e não num `useRef(...).current`: o valor é lido ao
  // desenhar (o `transform` e o fundo), e ref não se lê no desenho.
  const [x] = useState(() => new Animated.Value(0));
  const [largura, setLargura] = useState(0);
  const toque = useRef({ x0: 0, y0: 0, dx: 0, xAnterior: 0, tAnterior: 0, vx: 0, passou: false });

  const lados: LadosComAcao = { direita: Boolean(direita), esquerda: Boolean(esquerda) };
  const acoes: Record<Lado, AcaoDoDeslize | null> = { direita, esquerda };
  const limiar = limiarDo(largura);

  const comecar = (e: GestureResponderEvent) => {
    const { pageX, pageY, timestamp } = e.nativeEvent;
    toque.current = {
      x0: pageX,
      y0: pageY,
      dx: 0,
      xAnterior: pageX,
      tAnterior: timestamp,
      vx: 0,
      passou: false,
    };
  };

  const pega = (e: GestureResponderEvent) =>
    pegaODeslize(
      e.nativeEvent.pageX - toque.current.x0,
      e.nativeEvent.pageY - toque.current.y0,
      lados
    );

  const mover = (e: GestureResponderEvent) => {
    const { pageX, timestamp } = e.nativeEvent;
    const t = toque.current;
    const dx = pageX - t.x0;
    const passado = timestamp - t.tAnterior;
    if (passado > 0) {
      t.vx = (pageX - t.xAnterior) / passado;
      t.xAnterior = pageX;
      t.tAnterior = timestamp;
    }
    t.dx = dx;
    x.setValue(deslocamento(dx, largura, lados));
    // O toque leve ao cruzar o limiar diz "soltando aqui, vale" — e de
    // novo se o dedo volta, para a pessoa saber que desistiu.
    const passou = Math.abs(dx) >= limiar && lados[ladoDe(dx)];
    if (passou !== t.passou) {
      t.passou = passou;
      void Haptics.selectionAsync();
    }
  };

  // Com o "reduzir movimento" ligado, o cartão volta de uma vez: o dedo
  // levou o cartão, mas a volta é do app (ADR 0054).
  const voltar = () => {
    if (reduzido) {
      x.setValue(0);
      return;
    }
    Animated.spring(x, { toValue: 0, useNativeDriver: true, bounciness: 0, speed: 20 }).start();
  };

  const soltar = (e: GestureResponderEvent) => {
    const t = toque.current;
    const dx = e.nativeEvent.pageX - t.x0;
    const lado = ladoAoSoltar(dx, t.vx, limiar, lados);
    voltar();
    if (lado) acoes[lado]?.aoSoltar();
  };

  // O rótulo de trás só aparece com o cartão andando: parado, o fundo não
  // pode vazar pelo canto redondo do cartão.
  const visivel = (lado: Lado) =>
    x.interpolate({
      inputRange: lado === "direita" ? [0, 16] : [-16, 0],
      outputRange: lado === "direita" ? [0, 1] : [1, 0],
      extrapolate: "clamp",
    });

  const fundo = (lado: Lado) => {
    const acao = acoes[lado];
    if (!acao) return null;
    return (
      <Animated.View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: raio.grande,
            backgroundColor: acao.fundo,
            justifyContent: "center",
            alignItems: lado === "direita" ? "flex-start" : "flex-end",
            paddingHorizontal: espaco.folgado,
            opacity: visivel(lado),
          },
        ]}
      >
        <Text style={{ fontFamily: familias.display, fontSize: 18, color: acao.tinta }}>
          {acao.rotulo}
        </Text>
      </Animated.View>
    );
  };

  return (
    <View onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
      {fundo("direita")}
      {fundo("esquerda")}
      <Animated.View
        testID={testID}
        onTouchStart={comecar}
        onMoveShouldSetResponderCapture={pega}
        onMoveShouldSetResponder={pega}
        onResponderMove={mover}
        onResponderRelease={soltar}
        onResponderTerminate={voltar}
        onResponderTerminationRequest={() => false}
        style={{ transform: [{ translateX: x }] }}
      >
        {children}
      </Animated.View>
    </View>
  );
}
